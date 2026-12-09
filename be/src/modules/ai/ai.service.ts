import type { Prisma } from '@prisma/client';
import type {
  AiChatRequest,
  AiConversationDetail,
  AiConversationQuery,
  AiConversationSummary,
  AiHealth,
  AiIntent,
  AiMessageDto,
  AiMessageRole,
  AiSource,
  AiToolUsage,
  Paginated,
} from '@enghabit/shared';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { BadRequestError, NotFoundError, ServiceUnavailableError } from '../../common/errors/app-error.js';
import type { AuthUser } from '../../common/middlewares/auth-guard.js';
import * as featureService from '../feature-flags/feature.service.js';
import { getLlmProvider } from './llm/llm.factory.js';
import { runAgent, type AgentCallbacks, type AgentOutput } from './agent/agent.js';
import { createToolRegistry } from './tools/tool-registry.js';
import { searchKnowledge } from './rag/knowledge.service.js';
import * as memoryService from './memory/memory.service.js';
import { AiRateLimiter } from './ai.rate-limit.js';

/**
 * Điều phối một lượt chat: kiểm cấu hình và tần suất, quản lý hội thoại (bộ nhớ ngắn
 * hạn), gọi Agent, lưu câu trả lời. Tách hai bước `prepareChat` / `completeChat` để
 * controller gửi được lỗi kiểm tra (429, 404, 503) dưới dạng HTTP thường TRƯỚC khi mở
 * luồng SSE — mở luồng rồi thì mọi lỗi chỉ còn đi được dưới dạng sự kiện.
 */

const rateLimiter = new AiRateLimiter(env.AI_RATE_LIMIT_PER_MINUTE, env.AI_RATE_LIMIT_PER_DAY);
const toolRegistry = createToolRegistry();

/** Số lượt gần nhất nạp làm bộ nhớ ngắn hạn — Agent còn cắt tiếp cho vừa ngữ cảnh. */
const HISTORY_LIMIT = 20;
const TITLE_MAX = 80;

export interface PreparedChat {
  user: AuthUser;
  conversationId: number;
  conversationTitle: string;
  userMessageId: number;
  message: string;
  page?: string;
  setId?: number;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  previousIntents: AiIntent[];
  release: () => void;
}

function requireProvider(): NonNullable<ReturnType<typeof getLlmProvider>> {
  const provider = getLlmProvider();
  if (!provider) {
    throw new ServiceUnavailableError(
      'Trợ lý AI chưa được cấu hình trên máy chủ. Hãy báo quản trị viên.',
      'AI_NOT_CONFIGURED',
    );
  }
  return provider;
}

export async function prepareChat(user: AuthUser, input: AiChatRequest): Promise<PreparedChat> {
  requireProvider();
  const release = rateLimiter.acquire(user.id);

  try {
    let conversationId: number;
    let title: string;

    if (input.conversationId) {
      // Lọc theo userId ngay trong truy vấn: hội thoại của người khác là "không tìm thấy".
      const existing = await prisma.aiConversation.findFirst({
        where: { id: input.conversationId, userId: user.id },
        select: { id: true, title: true },
      });
      if (!existing) throw new NotFoundError('Không tìm thấy cuộc hội thoại');
      conversationId = existing.id;
      title = existing.title;
    } else {
      if (input.regenerate) throw new BadRequestError('Không có câu trả lời nào để tạo lại');
      const created = await prisma.aiConversation.create({
        data: { userId: user.id, title: makeTitle(input.message) },
      });
      conversationId = created.id;
      title = created.title;
    }

    const recent = await prisma.aiMessage.findMany({
      where: { conversationId },
      orderBy: { id: 'desc' },
      take: HISTORY_LIMIT + 2,
    });
    recent.reverse();

    let userMessageId: number;
    if (input.regenerate) {
      // Tạo lại câu trả lời cuối: câu hỏi cuối phải đúng là câu đang gửi, câu trả lời cũ bị thay.
      const lastUserIndex = recent.map((m) => m.role).lastIndexOf('USER');
      const lastUser = recent[lastUserIndex];
      if (!lastUser || lastUser.content !== input.message) {
        throw new BadRequestError('Chỉ tạo lại được câu trả lời cho câu hỏi cuối cùng');
      }
      const trailing = recent.slice(lastUserIndex + 1).map((m) => m.id);
      if (trailing.length) await prisma.aiMessage.deleteMany({ where: { id: { in: trailing }, conversationId } });
      recent.splice(lastUserIndex);
      userMessageId = lastUser.id;
    } else {
      const created = await prisma.aiMessage.create({
        data: { conversationId, role: 'USER', content: input.message },
      });
      userMessageId = created.id;
    }

    const lastAssistant = [...recent].reverse().find((m) => m.role === 'ASSISTANT');
    return {
      user,
      conversationId,
      conversationTitle: title,
      userMessageId,
      message: input.message,
      page: input.context?.page,
      setId: input.context?.setId,
      history: recent
        .slice(-HISTORY_LIMIT)
        .filter((m) => m.content.trim())
        .map((m) => ({ role: m.role === 'USER' ? ('user' as const) : ('assistant' as const), content: m.content })),
      previousIntents: lastAssistant ? asArray<AiIntent>(lastAssistant.intents) : [],
      release,
    };
  } catch (error) {
    release();
    throw error;
  }
}

export interface CompletedChat {
  output: AgentOutput;
  message: AiMessageDto | null;
}

export async function completeChat(
  prepared: PreparedChat,
  signal: AbortSignal,
  callbacks: AgentCallbacks,
): Promise<CompletedChat> {
  try {
    const provider = requireProvider();
    const [flags, memories, account] = await Promise.all([
      featureService.getFlags(),
      memoryService.listMemories(prepared.user.id),
      prisma.user.findUnique({ where: { id: prepared.user.id }, select: { name: true } }),
    ]);

    const output = await runAgent(
      {
        provider,
        tools: toolRegistry,
        searchKnowledge,
        contextTokens: env.LLM_CONTEXT_TOKENS,
        maxOutputTokens: env.LLM_MAX_OUTPUT_TOKENS,
        temperature: env.LLM_TEMPERATURE,
      },
      {
        userId: prepared.user.id,
        timezone: prepared.user.timezone,
        userName: account?.name ?? null,
        flags,
        message: prepared.message,
        history: prepared.history,
        previousIntents: prepared.previousIntents,
        page: prepared.page,
        setId: prepared.setId,
        memories,
        signal,
      },
      callbacks,
    );

    if (output.error) {
      logger.warn({ userId: prepared.user.id, code: output.error.code, err: output.error.message }, '[ai] Lượt chat lỗi');
    }

    // Không có chữ nào thì không lưu tin trả lời rỗng — người dùng bấm "Thử lại" là hỏi lại đúng câu đó.
    if (!output.content) return { output, message: null };

    const saved = await prisma.aiMessage.create({
      data: {
        conversationId: prepared.conversationId,
        role: 'ASSISTANT',
        content: output.content,
        intents: output.intents,
        sources: output.sources as unknown as Prisma.InputJsonValue,
        toolUsage: output.toolUsage as unknown as Prisma.InputJsonValue,
        suggestions: output.suggestions,
        isPartial: Boolean(output.error),
      },
    });
    await prisma.aiConversation.update({ where: { id: prepared.conversationId }, data: { updatedAt: new Date() } });
    return { output, message: toMessageDto(saved) };
  } finally {
    prepared.release();
  }
}

// ---------------------------------------------------------------------------
// Hội thoại
// ---------------------------------------------------------------------------

export async function listConversations(userId: number, query: AiConversationQuery): Promise<Paginated<AiConversationSummary>> {
  const where = { userId };
  const [rows, total] = await Promise.all([
    prisma.aiConversation.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: { id: true, title: true, updatedAt: true },
    }),
    prisma.aiConversation.count({ where }),
  ]);
  return {
    items: rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updatedAt.toISOString() })),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

export async function getConversation(userId: number, conversationId: number): Promise<AiConversationDetail> {
  const conversation = await prisma.aiConversation.findFirst({
    where: { id: conversationId, userId },
    include: { messages: { orderBy: { id: 'asc' } } },
  });
  if (!conversation) throw new NotFoundError('Không tìm thấy cuộc hội thoại');
  return {
    id: conversation.id,
    title: conversation.title,
    updatedAt: conversation.updatedAt.toISOString(),
    messages: conversation.messages.map(toMessageDto),
  };
}

export async function deleteConversation(userId: number, conversationId: number): Promise<void> {
  const { count } = await prisma.aiConversation.deleteMany({ where: { id: conversationId, userId } });
  if (count === 0) throw new NotFoundError('Không tìm thấy cuộc hội thoại');
}

export async function clearConversations(userId: number): Promise<void> {
  await prisma.aiConversation.deleteMany({ where: { userId } });
}

export async function getHealth(): Promise<AiHealth> {
  const provider = getLlmProvider();
  if (!provider) return { configured: false, provider: null, model: null, reachable: false };
  return {
    configured: true,
    provider: provider.name,
    model: provider.model,
    reachable: await provider.ping(AbortSignal.timeout(6_000)),
  };
}

// ---------------------------------------------------------------------------

function makeTitle(message: string): string {
  const oneLine = message.replace(/\s+/g, ' ').trim();
  return oneLine.length > TITLE_MAX ? `${oneLine.slice(0, TITLE_MAX - 1)}…` : oneLine;
}

function asArray<T>(value: Prisma.JsonValue | null): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function toMessageDto(row: {
  id: number;
  role: string;
  content: string;
  intents: Prisma.JsonValue | null;
  sources: Prisma.JsonValue | null;
  toolUsage: Prisma.JsonValue | null;
  suggestions: Prisma.JsonValue | null;
  isPartial: boolean;
  createdAt: Date;
}): AiMessageDto {
  return {
    id: row.id,
    role: row.role as AiMessageRole,
    content: row.content,
    intents: asArray<AiIntent>(row.intents),
    sources: asArray<AiSource>(row.sources),
    toolUsage: asArray<AiToolUsage>(row.toolUsage),
    suggestions: asArray<string>(row.suggestions),
    isPartial: row.isPartial,
    createdAt: row.createdAt.toISOString(),
  };
}
