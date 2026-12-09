import crypto from 'node:crypto';
import {
  AiIntent,
  addDays,
  startOfMonth,
  startOfWeek,
  todayLocalDate,
  type AiMemoryDto,
  type AiSource,
  type AiToolUsage,
  type FeatureFlagMap,
} from '@enghabit/shared';
import { logger } from '../../../lib/logger.js';
import { LlmError, type LlmMessage, type LlmProvider, type LlmToolCall } from '../llm/llm.types.js';
import type { KnowledgeCategory } from '../rag/chunker.js';
import type { KnowledgeHit, SearchOptions } from '../rag/knowledge.service.js';
import type { ToolRegistry } from '../tools/tool-registry.js';
import { toToolSpec, type AgentTool } from '../tools/tool.types.js';
import { detectIntents, intentsFromTools, needsLearningData } from './intent.js';
import { buildKnowledgeBlock, buildSystemPrompt } from './system-prompt.js';
import { normalizeText } from './text-normalize.js';
import { suggestFollowUps } from './suggestions.js';

/**
 * Agent Core — một lượt hỏi đáp:
 *
 *   1. Nhận diện ý định (định hướng, không quyết định).
 *   2. Tìm tài liệu liên quan trong kho tri thức (RAG) — chỉ nhồi khi vượt ngưỡng.
 *   3. Câu hỏi cần số liệu học tập → LẤY SẴN số liệu thật bằng công cụ trước khi hỏi mô
 *      hình. Mô hình nhỏ hay "quên" gọi công cụ rồi tự đặt ra con số; lấy sẵn thì con số
 *      đầu tiên nó nhìn thấy là con số thật.
 *   4. Vòng tool calling: mô hình gọi công cụ → backend kiểm đối số, chạy, trả kết quả →
 *      mô hình viết tiếp. Tối đa MAX_ROUNDS vòng, vòng cuối không đưa công cụ nữa để buộc
 *      mô hình trả lời.
 *
 * Agent không chạm DB hay HTTP: nhận provider, sổ công cụ và hàm tìm tài liệu qua tham số,
 * nên test chạy được với provider giả.
 */

const MAX_ROUNDS = 4;
const MAX_TOOL_CALLS = 8;
const TOOL_TIMEOUT_MS = 15_000;
/** Trần kích thước kết quả một công cụ gửi lại cho mô hình. */
const MAX_TOOL_RESULT_CHARS = 6_000;
const MAX_HISTORY_MESSAGE_CHARS = 2_000;

export interface AgentDeps {
  provider: LlmProvider;
  tools: ToolRegistry;
  searchKnowledge: (query: string, options?: SearchOptions) => Promise<KnowledgeHit[]>;
  contextTokens: number;
  maxOutputTokens: number;
  temperature: number;
}

export interface AgentInput {
  userId: number;
  timezone: string;
  userName: string | null;
  flags: FeatureFlagMap;
  message: string;
  /** Các lượt trước, cũ → mới, không gồm câu hỏi hiện tại. */
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  previousIntents: AiIntent[];
  page?: string;
  setId?: number;
  memories: AiMemoryDto[];
  signal: AbortSignal;
}

export interface AgentCallbacks {
  onStatus?: (phase: 'thinking' | 'tool' | 'answering', tool?: string, label?: string) => void;
  onDelta?: (text: string) => void;
}

export interface AgentOutput {
  content: string;
  intents: AiIntent[];
  sources: AiSource[];
  toolUsage: AiToolUsage[];
  suggestions: string[];
  /** Lỗi nhà cung cấp giữa chừng — `content` khi đó là phần đã nhận được. */
  error: LlmError | null;
}

export function detectAgentIntents(input: Pick<AgentInput, 'message' | 'page' | 'previousIntents'>): AiIntent[] {
  return detectIntents(input.message, { page: input.page, previousIntents: input.previousIntents }).intents;
}

export async function runAgent(deps: AgentDeps, input: AgentInput, callbacks: AgentCallbacks = {}): Promise<AgentOutput> {
  const { intents: detected, isFollowUp, isSmallTalk } = detectIntents(input.message, {
    page: input.page,
    previousIntents: input.previousIntents,
  });
  // Ngoài phạm vi và câu xã giao: không tìm tài liệu, không đưa công cụ — chỉ trả lời ngắn.
  const outOfScope = isSmallTalk || (detected.length === 1 && detected[0] === AiIntent.OUT_OF_SCOPE);
  const usage: AiToolUsage[] = [];
  const toolIntents: AiIntent[] = [];
  const sources: AiSource[] = [];
  let toolCalls = 0;

  callbacks.onStatus?.('thinking');

  // --- 2. RAG -------------------------------------------------------------
  const lastUserTurn = [...input.history].reverse().find((m) => m.role === 'user')?.content ?? '';
  const query = isFollowUp && lastUserTurn ? `${lastUserTurn}\n${input.message}` : input.message;
  let knowledge: KnowledgeHit[] = [];
  if (!outOfScope) {
    try {
      knowledge = await deps.searchKnowledge(query, {
        limit: 3,
        preferCategories: preferredCategories(detected),
        signal: input.signal,
      });
    } catch (error) {
      // Kho tri thức lỗi không được làm hỏng cả câu trả lời — trợ lý vẫn trả lời được, chỉ thiếu nguồn.
      logger.warn({ err: (error as Error).message }, '[ai] Tìm tài liệu thất bại');
    }
  }

  // --- Dựng hội thoại gửi mô hình ----------------------------------------
  const available = deps.tools.available(input.flags);
  const offered = outOfScope ? [] : selectTools(available, detected);
  const today = todayLocalDate(input.timezone);

  const system = buildSystemPrompt({
    today,
    timezone: input.timezone,
    userName: input.userName,
    page: input.page,
    memories: input.memories,
  });
  const knowledgeBlock = knowledge.length ? buildKnowledgeBlock(knowledge) : null;
  const userContent = input.setId
    ? `${input.message}\n\n(Người dùng đang xem bộ thẻ có id ${input.setId}.)`
    : input.message;

  const fixedTokens =
    estimateTokens(system) + estimateTokens(knowledgeBlock ?? '') + estimateTokens(userContent) + 120 * offered.length;
  const history = trimHistory(input.history, deps.contextTokens - deps.maxOutputTokens - fixedTokens - 1_500);

  const messages: LlmMessage[] = [{ role: 'system', content: system }, ...history];
  if (knowledgeBlock) messages.push({ role: 'system', content: knowledgeBlock });
  messages.push({ role: 'user', content: userContent });

  const ctx = { userId: input.userId, timezone: input.timezone, flags: input.flags, signal: input.signal };

  const execute = async (call: LlmToolCall): Promise<string> => {
    toolCalls += 1;
    const tool = deps.tools.find(call.name);
    if (!tool || !available.includes(tool)) {
      usage.push({ name: call.name, label: call.name, ok: false });
      return JSON.stringify({ loi: `Công cụ "${call.name}" không tồn tại hoặc đang tắt.` });
    }
    callbacks.onStatus?.('tool', tool.name, tool.label);

    const parsed = tool.schema.safeParse(call.arguments);
    if (!parsed.success) {
      usage.push({ name: tool.name, label: tool.label, ok: false });
      logger.info({ userId: input.userId, tool: tool.name, ok: false, reason: 'invalid_args' }, '[ai] tool');
      return JSON.stringify({
        loi: 'Đối số không hợp lệ',
        chiTiet: parsed.error.issues.map((i) => `${i.path.join('.') || '(gốc)'}: ${i.message}`).slice(0, 5),
      });
    }

    const started = Date.now();
    try {
      const result = await withTimeout(tool.run(ctx, parsed.data), TOOL_TIMEOUT_MS, input.signal);
      usage.push({ name: tool.name, label: tool.label, ok: true });
      toolIntents.push(tool.intent);
      for (const source of result.sources ?? []) {
        if (!sources.some((s) => s.title === source.title)) sources.push(source);
      }
      logger.info({ userId: input.userId, tool: tool.name, ok: true, ms: Date.now() - started }, '[ai] tool');
      return truncate(JSON.stringify(result.data ?? null), MAX_TOOL_RESULT_CHARS);
    } catch (error) {
      usage.push({ name: tool.name, label: tool.label, ok: false });
      logger.warn(
        { userId: input.userId, tool: tool.name, ok: false, ms: Date.now() - started, err: (error as Error).message },
        '[ai] tool',
      );
      return JSON.stringify({ loi: 'Công cụ tạm thời không lấy được dữ liệu. Hãy nói rõ với người dùng là chưa lấy được số liệu, không đoán.' });
    }
  };

  // --- 3. Lấy sẵn số liệu học tập ----------------------------------------
  if (needsLearningData(detected)) {
    const prefetch = plannedPrefetch(input.message, today, available);
    if (prefetch.length) {
      const calls: LlmToolCall[] = prefetch.map((p) => ({ id: `prefetch_${crypto.randomUUID()}`, name: p.name, arguments: p.args }));
      messages.push({ role: 'assistant', content: '', toolCalls: calls });
      for (const call of calls) {
        messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: await execute(call) });
      }
    }
  }

  // --- 4. Vòng tool calling ----------------------------------------------
  let content = '';
  let answering = false;
  let error: LlmError | null = null;

  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const lastRound = round === MAX_ROUNDS - 1 || toolCalls >= MAX_TOOL_CALLS;
      const pendingCalls: LlmToolCall[] = [];
      let roundText = '';

      for await (const chunk of deps.provider.chatStream({
        messages,
        tools: lastRound || !offered.length ? undefined : offered.map(toToolSpec),
        maxTokens: deps.maxOutputTokens,
        temperature: deps.temperature,
        signal: input.signal,
      })) {
        if (chunk.type === 'text') {
          if (!answering) {
            answering = true;
            callbacks.onStatus?.('answering');
          }
          roundText += chunk.text;
          content += chunk.text;
          callbacks.onDelta?.(chunk.text);
        } else if (chunk.type === 'tool_call') {
          pendingCalls.push(chunk.call);
        }
      }

      if (!pendingCalls.length || lastRound) break;

      // Chỉ ghi vào hội thoại những lời gọi thật sự chạy: lời gọi không có kết quả đi kèm
      // làm API kiểu OpenAI từ chối cả lượt sau.
      const runnable = pendingCalls.slice(0, Math.max(0, MAX_TOOL_CALLS - toolCalls));
      if (!runnable.length) break;
      messages.push({ role: 'assistant', content: roundText, toolCalls: runnable });
      for (const call of runnable) {
        messages.push({ role: 'tool', toolCallId: call.id, name: call.name, content: await execute(call) });
      }
      // Đoạn chữ trước lời gọi công cụ thường là "để mình xem..." — xuống dòng cho câu trả lời thật.
      if (roundText.trim()) {
        content += '\n\n';
        callbacks.onDelta?.('\n\n');
      }
    }
  } catch (caught) {
    error = caught instanceof LlmError ? caught : new LlmError('BAD_RESPONSE', (caught as Error).message);
  }

  // --- Tổng hợp ----------------------------------------------------------
  const finalContent = content.trim();
  const intents = intentsFromTools(toolIntents, detected);
  const cited = knowledge.filter((k) => finalContent.includes(`[${k.ref}]`));
  const knowledgeSources = (cited.length ? cited : knowledge.slice(0, 1)).map((k) => ({
    kind: 'KNOWLEDGE' as const,
    title: `${k.docTitle} › ${k.heading}`,
    route: k.route ?? undefined,
  }));

  return {
    content: finalContent,
    intents,
    sources: [...knowledgeSources, ...sources].slice(0, 8),
    toolUsage: usage,
    suggestions: error ? [] : suggestFollowUps(intents, input.message),
    error,
  };
}

// ---------------------------------------------------------------------------

/** Mô hình nhỏ chọn công cụ kém khi bị đưa quá nhiều: chỉ đưa nhóm hợp với câu hỏi. */
function selectTools(available: AgentTool[], intents: AiIntent[]): AgentTool[] {
  const languageOnly = intents.every((i) =>
    [
      AiIntent.GRAMMAR_HELP,
      AiIntent.VOCABULARY_HELP,
      AiIntent.READING_HELP,
      AiIntent.WRITING_HELP,
      AiIntent.LISTENING_HELP,
      AiIntent.SPEAKING_HELP,
    ].includes(i as never),
  );
  if (!languageOnly) return available;
  const allowed = new Set(['search_knowledge', 'lookup_word_in_my_sets', 'search_study_sets', 'get_study_set', 'save_learner_memory']);
  return available.filter((t) => allowed.has(t.name));
}

function preferredCategories(intents: AiIntent[]): KnowledgeCategory[] {
  const set = new Set<KnowledgeCategory>();
  for (const intent of intents) {
    if (intent === AiIntent.SYSTEM_GUIDE || intent === AiIntent.NAVIGATION_HELP) set.add('SYSTEM_GUIDE').add('FAQ');
    if (intent === AiIntent.GRAMMAR_HELP || intent === AiIntent.WRITING_HELP) set.add('GRAMMAR');
    if (intent === AiIntent.VOCABULARY_HELP) set.add('VOCABULARY');
    if ([AiIntent.LEARNING_ADVICE, AiIntent.STUDY_PLAN, AiIntent.PROGRESS_ANALYSIS, AiIntent.SPEAKING_HELP, AiIntent.LISTENING_HELP, AiIntent.READING_HELP].includes(intent as never)) {
      set.add('LEARNING_METHOD');
    }
  }
  return [...set];
}

/**
 * Chọn công cụ lấy sẵn theo khoảng thời gian trong câu hỏi. "Tuần trước", "tháng trước",
 * "hôm qua" là khoảng đã qua → báo cáo theo khoảng; còn lại → thống kê kỳ hiện tại.
 */
export function plannedPrefetch(
  message: string,
  today: string,
  available: AgentTool[],
): Array<{ name: string; args: Record<string, unknown> }> {
  const has = (name: string): boolean => available.some((t) => t.name === name);
  const text = normalizeText(message);
  const plan: Array<{ name: string; args: Record<string, unknown> }> = [];

  const thisWeek = startOfWeek(today);
  const thisMonth = startOfMonth(today);
  let past: { from: string; to: string } | null = null;
  if (/\btuan truoc\b|\blast week\b/.test(text)) past = { from: addDays(thisWeek, -7), to: addDays(thisWeek, -1) };
  else if (/\bthang truoc\b|\blast month\b/.test(text)) past = { from: startOfMonth(addDays(thisMonth, -1)), to: addDays(thisMonth, -1) };
  else if (/\bhom qua\b|\byesterday\b/.test(text)) past = { from: addDays(today, -1), to: addDays(today, -1) };

  if (past && has('get_learning_report')) {
    plan.push({ name: 'get_learning_report', args: past });
  } else if (has('get_learning_summary')) {
    const range = /\bhom nay\b|\btoday\b/.test(text) ? 'day' : /\bthang\b|\bmonth\b/.test(text) ? 'month' : 'week';
    plan.push({ name: 'get_learning_summary', args: { range } });
  }
  if (has('get_goals_progress')) plan.push({ name: 'get_goals_progress', args: {} });
  if (has('get_review_status')) plan.push({ name: 'get_review_status', args: {} });
  return plan;
}

/** Ước lượng token thô (≈3 ký tự/token cho tiếng Việt có dấu) — đủ để chừa chỗ, không cần chính xác. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

/** Giữ các lượt MỚI NHẤT vừa ngân sách; lượt cũ rơi trước. */
export function trimHistory(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  budgetTokens: number,
): LlmMessage[] {
  const kept: LlmMessage[] = [];
  let used = 0;
  for (const turn of [...history].reverse()) {
    const content = truncate(turn.content, MAX_HISTORY_MESSAGE_CHARS);
    const cost = estimateTokens(content) + 4;
    if (used + cost > budgetTokens) break;
    used += cost;
    kept.unshift({ role: turn.role, content });
  }
  // Không bắt đầu bằng câu trả lời mồ côi — mô hình đọc thành "mình đã tự nói câu này".
  while (kept[0]?.role === 'assistant') kept.shift();
  return kept;
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…(đã cắt bớt)`;
}

function withTimeout<T>(promise: Promise<T>, ms: number, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Công cụ chạy quá thời gian')), ms);
    const onAbort = (): void => reject(new Error('Đã huỷ'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
