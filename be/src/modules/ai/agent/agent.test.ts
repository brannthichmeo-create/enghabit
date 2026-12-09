import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AiIntent, FeatureKey, allFeaturesEnabled, type FeatureFlagMap } from '@enghabit/shared';

// Logger đọc biến môi trường lúc nạp — test Agent không cần môi trường thật.
vi.mock('../../../lib/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));

const { runAgent } = await import('./agent.js');
const { createToolRegistry } = await import('../tools/tool-registry.js');
const { defineTool } = await import('../tools/tool.types.js');
const { LlmError } = await import('../llm/llm.types.js');
type LlmChatRequest = import('../llm/llm.types.js').LlmChatRequest;
type LlmStreamChunk = import('../llm/llm.types.js').LlmStreamChunk;
type LlmProvider = import('../llm/llm.types.js').LlmProvider;
type KnowledgeHit = import('../rag/knowledge.service.js').KnowledgeHit;

/** Provider giả: mỗi lượt gọi phát một kịch bản; ghi lại mọi yêu cầu để soi. */
function fakeProvider(rounds: Array<LlmStreamChunk[] | Error>): LlmProvider & { requests: LlmChatRequest[] } {
  const requests: LlmChatRequest[] = [];
  let call = 0;
  return {
    name: 'fake',
    model: 'fake',
    embeddingModel: null,
    requests,
    async *chatStream(request) {
      // Chụp lại bản sao: Agent tiếp tục đẩy tin nhắn vào cùng mảng sau mỗi vòng.
      requests.push({ ...request, messages: [...request.messages] });
      const script = rounds[Math.min(call, rounds.length - 1)];
      call += 1;
      if (script instanceof Error) throw script;
      for (const chunk of script ?? []) {
        if (chunk.type === 'text' && chunk.text === '__THROW__') throw new LlmError('UNAVAILABLE', 'đứt giữa chừng');
        yield chunk;
      }
    },
    embed: async () => [],
    ping: async () => true,
  };
}

const text = (t: string): LlmStreamChunk => ({ type: 'text', text: t });
const callTool = (name: string, args: Record<string, unknown> = {}): LlmStreamChunk => ({
  type: 'tool_call',
  call: { id: `call_${name}_${Math.random()}`, name, arguments: args },
});

const runs: Array<{ name: string; userId: number; args: unknown }> = [];

const summaryTool = defineTool({
  name: 'get_learning_summary',
  label: 'Xem tóm tắt',
  description: 'Tóm tắt học tập',
  schema: z.object({ range: z.enum(['day', 'week', 'month']).default('week') }).strict(),
  intent: AiIntent.PROGRESS_ANALYSIS,
  run: async (ctx, args) => {
    runs.push({ name: 'get_learning_summary', userId: ctx.userId, args });
    return { data: { tuHocMoi: 12 }, sources: [{ kind: 'DATA', title: 'Thống kê', route: '/report' }] };
  },
});

const goalsTool = defineTool({
  name: 'get_goals_progress',
  label: 'Xem mục tiêu',
  description: 'Mục tiêu',
  schema: z.object({}).strict(),
  intent: AiIntent.PROGRESS_ANALYSIS,
  requires: [FeatureKey.GOALS],
  run: async (ctx) => {
    runs.push({ name: 'get_goals_progress', userId: ctx.userId, args: {} });
    return { data: [] };
  },
});

const brokenTool = defineTool({
  name: 'get_review_status',
  label: 'Xem thẻ cần ôn',
  description: 'Thẻ cần ôn',
  schema: z.object({}).strict(),
  intent: AiIntent.PROGRESS_ANALYSIS,
  run: async () => {
    throw new Error('DB sập');
  },
});

function setup(
  rounds: Array<LlmStreamChunk[] | Error>,
  options: { flags?: FeatureFlagMap; knowledge?: KnowledgeHit[]; message?: string } = {},
) {
  const provider = fakeProvider(rounds);
  const searchKnowledge = vi.fn(async () => options.knowledge ?? []);
  const deltas: string[] = [];
  const run = () =>
    runAgent(
      {
        provider,
        tools: createToolRegistry([summaryTool, goalsTool, brokenTool]),
        searchKnowledge,
        contextTokens: 8_192,
        maxOutputTokens: 512,
        temperature: 0.2,
      },
      {
        userId: 7,
        timezone: 'Asia/Ho_Chi_Minh',
        userName: 'Lan',
        flags: options.flags ?? allFeaturesEnabled(),
        message: options.message ?? 'Giải thích giúp tôi một chút',
        history: [],
        previousIntents: [],
        memories: [],
        signal: new AbortController().signal,
      },
      { onDelta: (t) => deltas.push(t) },
    );
  return { provider, searchKnowledge, deltas, run };
}

beforeEach(() => {
  runs.length = 0;
});

describe('Agent — vòng gọi công cụ', () => {
  it('chạy công cụ mô hình yêu cầu, gửi kết quả lại rồi lấy câu trả lời', async () => {
    const { provider, run, deltas } = setup([[callTool('get_learning_summary', { range: 'day' })], [text('Hôm nay bạn học 12 từ.')]]);
    const out = await run();

    expect(runs).toEqual([{ name: 'get_learning_summary', userId: 7, args: { range: 'day' } }]);
    expect(out.content).toBe('Hôm nay bạn học 12 từ.');
    expect(deltas.join('')).toContain('12 từ');
    expect(out.toolUsage).toEqual([{ name: 'get_learning_summary', label: 'Xem tóm tắt', ok: true }]);
    expect(out.intents).toContain(AiIntent.PROGRESS_ANALYSIS);
    expect(out.sources).toContainEqual({ kind: 'DATA', title: 'Thống kê', route: '/report' });

    const second = provider.requests[1]!;
    const toolMessage = second.messages.find((m) => m.role === 'tool');
    expect(toolMessage?.content).toContain('"tuHocMoi":12');
  });

  it('danh tính lấy từ phiên, mô hình nhét userId vào đối số thì bị từ chối', async () => {
    const { provider, run } = setup([[callTool('get_learning_summary', { range: 'week', userId: 5 })], [text('Mình chưa lấy được.')]]);
    const out = await run();

    expect(runs).toHaveLength(0);
    expect(out.toolUsage).toEqual([{ name: 'get_learning_summary', label: 'Xem tóm tắt', ok: false }]);
    const toolMessage = provider.requests[1]!.messages.find((m) => m.role === 'tool');
    expect(toolMessage?.content).toContain('Đối số không hợp lệ');
  });

  it('công cụ của tính năng đã tắt không được đưa ra, gọi bừa cũng không chạy', async () => {
    const flags = { ...allFeaturesEnabled(), [FeatureKey.GOALS]: false };
    const { provider, run } = setup([[callTool('get_goals_progress')], [text('ok')]], { flags });
    const out = await run();

    expect(provider.requests[0]!.tools?.map((t) => t.name)).not.toContain('get_goals_progress');
    expect(runs).toHaveLength(0);
    expect(out.toolUsage[0]?.ok).toBe(false);
  });

  it('công cụ lỗi thì báo mô hình không được đoán, câu trả lời vẫn ra', async () => {
    const { provider, run } = setup([[callTool('get_review_status')], [text('Mình chưa lấy được số thẻ cần ôn.')]]);
    const out = await run();

    expect(out.content).toContain('chưa lấy được');
    expect(out.toolUsage).toEqual([{ name: 'get_review_status', label: 'Xem thẻ cần ôn', ok: false }]);
    expect(provider.requests[1]!.messages.find((m) => m.role === 'tool')?.content).toContain('không đoán');
  });

  it('mô hình gọi công cụ mãi thì dừng sau số vòng tối đa, vòng cuối không đưa công cụ', async () => {
    const { provider, run } = setup([[callTool('get_learning_summary')]]);
    await run();

    expect(provider.requests.length).toBe(4);
    expect(provider.requests.at(-1)!.tools).toBeUndefined();
    expect(provider.requests[0]!.tools?.length).toBeGreaterThan(0);
  });
});

describe('Agent — lấy sẵn số liệu thật', () => {
  it('câu hỏi tiến độ: chạy công cụ số liệu TRƯỚC khi hỏi mô hình', async () => {
    const { provider, run } = setup([[text('Tuần này bạn học 12 từ.')]], {
      message: 'Tuần này tôi học được bao nhiêu từ?',
    });
    const out = await run();

    expect(runs.map((r) => r.name)).toEqual(['get_learning_summary', 'get_goals_progress']);
    expect(runs[0]!.args).toEqual({ range: 'week' });
    const first = provider.requests[0]!;
    expect(first.messages.filter((m) => m.role === 'tool')).toHaveLength(3);
    expect(out.toolUsage.map((u) => u.ok)).toEqual([true, true, false]);
  });

  it('câu hỏi ngữ pháp không lấy số liệu học tập', async () => {
    const { provider, run } = setup([[text('Hiện tại hoàn thành là...')]], { message: 'Thì hiện tại hoàn thành dùng khi nào?' });
    await run();

    expect(runs).toHaveLength(0);
    expect(provider.requests[0]!.tools?.map((t) => t.name) ?? []).not.toContain('get_learning_summary');
  });
});

describe('Agent — tài liệu và phạm vi', () => {
  const hit: KnowledgeHit = {
    ref: 'K1',
    docId: 'he-thong/thu-vien.md',
    docTitle: 'Thư viện',
    heading: 'Tạo bộ thẻ riêng',
    category: 'SYSTEM_GUIDE',
    route: '/library',
    content: 'Bấm Tạo bộ thẻ.',
    score: 1,
  };

  it('gửi tài liệu cho mô hình và trả nguồn đã trích', async () => {
    const { provider, run } = setup([[text('Vào Thư viện rồi bấm Tạo bộ thẻ [K1].')]], {
      knowledge: [hit],
      message: 'Làm sao tạo bộ thẻ mới?',
    });
    const out = await run();

    expect(provider.requests[0]!.messages.some((m) => m.role === 'system' && m.content.includes('Bấm Tạo bộ thẻ.'))).toBe(true);
    expect(out.sources[0]).toEqual({ kind: 'KNOWLEDGE', title: 'Thư viện › Tạo bộ thẻ riêng', route: '/library' });
  });

  it('câu hỏi ngoài phạm vi: không tìm tài liệu, không đưa công cụ', async () => {
    const { provider, searchKnowledge, run } = setup([[text('Mình chỉ hỗ trợ học tiếng Anh thôi nhé.')]], {
      message: 'Thời tiết hôm nay thế nào?',
    });
    const out = await run();

    expect(searchKnowledge).not.toHaveBeenCalled();
    expect(provider.requests[0]!.tools).toBeUndefined();
    expect(out.intents).toEqual([AiIntent.OUT_OF_SCOPE]);
  });

  it('nhà cung cấp lỗi giữa chừng: giữ phần đã nhận và trả lỗi', async () => {
    const { run } = setup([[text('Phần đầu '), text('__THROW__')]]);
    const out = await run();

    expect(out.content).toBe('Phần đầu');
    expect(out.error?.code).toBe('UNAVAILABLE');
    expect(out.suggestions).toEqual([]);
  });
});

describe('Agent — câu xã giao', () => {
  it('không tìm tài liệu, không lấy số liệu, không đưa công cụ', async () => {
    const { provider, searchKnowledge, run } = setup([[text('Không có gì, chúc bạn học vui!')]], { message: 'Cảm ơn nhé' });
    await run();
    expect(searchKnowledge).not.toHaveBeenCalled();
    expect(runs).toHaveLength(0);
    expect(provider.requests[0]!.tools).toBeUndefined();
  });
});
