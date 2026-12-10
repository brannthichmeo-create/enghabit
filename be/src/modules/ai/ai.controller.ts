import type { Request, Response } from 'express';
import { aiConversationQuerySchema, type AiChatRequest, type AiStreamEvent } from '@enghabit/shared';
import { currentUser } from '../../common/middlewares/auth-guard.js';
import { getValidatedQuery } from '../../common/middlewares/validate.js';
import { BadRequestError, ServiceUnavailableError } from '../../common/errors/app-error.js';
import { logger } from '../../lib/logger.js';
import * as service from './ai.service.js';
import * as memoryService from './memory/memory.service.js';

function parseId(raw: string | undefined): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequestError('ID không hợp lệ');
  return id;
}

/** Lỗi nhà cung cấp → câu người dùng đọc được. Không lộ URL, khoá hay chi tiết nội bộ. */
function providerErrorMessage(code: string): string {
  switch (code) {
    case 'TIMEOUT':
      return 'Trợ lý suy nghĩ quá lâu nên đã dừng. Thử hỏi ngắn gọn hơn nhé.';
    case 'RATE_LIMITED':
      return 'Dịch vụ AI đang quá tải. Thử lại sau ít phút nhé.';
    case 'AUTH':
      return 'Máy chủ chưa kết nối được dịch vụ AI. Hãy báo quản trị viên.';
    case 'ABORTED':
      return 'Đã dừng câu trả lời.';
    default:
      return 'Trợ lý tạm thời không phản hồi. Thử lại sau ít phút nhé.';
  }
}

export async function health(_req: Request, res: Response): Promise<void> {
  res.json(await service.getHealth());
}

/** Chat không stream — cho client không đọc được SSE (và cho test). */
export async function chat(req: Request, res: Response): Promise<void> {
  const prepared = await service.prepareChat(currentUser(req), req.body as AiChatRequest);
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  const { output, message } = await service.completeChat(prepared, controller.signal, {});
  if (!message) {
    throw new ServiceUnavailableError(providerErrorMessage(output.error?.code ?? 'UNAVAILABLE'), 'AI_PROVIDER_ERROR');
  }
  res.json({ conversationId: prepared.conversationId, title: prepared.conversationTitle, message });
}

/**
 * Chat stream qua Server-Sent Events.
 *
 * Kiểm tra (đăng nhập, cờ tính năng, tần suất, quyền với hội thoại) chạy TRƯỚC khi mở
 * luồng, nên lỗi ở bước đó vẫn là HTTP 4xx/5xx bình thường. Người dùng đóng kết nối (bấm
 * Dừng, đóng tab) thì huỷ luôn lời gọi mô hình — không đốt GPU cho câu trả lời không ai đọc.
 */
export async function chatStream(req: Request, res: Response): Promise<void> {
  const prepared = await service.prepareChat(currentUser(req), req.body as AiChatRequest);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    // Chặn proxy (nginx, Vite dev server) gom cả luồng lại rồi mới gửi một lần.
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableFinished) controller.abort();
  });

  const send = (event: AiStreamEvent): void => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  // Nhịp giữ kết nối: proxy đóng luồng im lặng quá lâu trong lúc mô hình còn đang nghĩ.
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 15_000);

  try {
    send({
      type: 'start',
      conversationId: prepared.conversationId,
      userMessageId: prepared.userMessageId,
      intents: [],
    });

    const { output, message } = await service.completeChat(prepared, controller.signal, {
      onStatus: (phase, tool, label) => send({ type: 'status', phase, tool, label }),
      onDelta: (text) => send({ type: 'delta', text }),
    });

    if (message) {
      send({ type: 'done', message, conversationId: prepared.conversationId, title: prepared.conversationTitle });
    }
    if (output.error && output.error.code !== 'ABORTED') {
      send({ type: 'error', code: output.error.code, message: providerErrorMessage(output.error.code) });
    }
  } catch (error) {
    logger.error({ err: error }, '[ai] Luồng chat lỗi');
    send({ type: 'error', code: 'INTERNAL', message: 'Có lỗi xảy ra khi trả lời. Thử lại nhé.' });
  } finally {
    clearInterval(heartbeat);
    res.end();
  }
}

export async function listConversations(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  res.json(await service.listConversations(user.id, getValidatedQuery(req, aiConversationQuerySchema)));
}

export async function getConversation(req: Request, res: Response): Promise<void> {
  res.json(await service.getConversation(currentUser(req).id, parseId(req.params.id)));
}

export async function deleteConversation(req: Request, res: Response): Promise<void> {
  await service.deleteConversation(currentUser(req).id, parseId(req.params.id));
  res.status(204).end();
}

export async function clearConversations(req: Request, res: Response): Promise<void> {
  await service.clearConversations(currentUser(req).id);
  res.status(204).end();
}

export async function listMemories(req: Request, res: Response): Promise<void> {
  res.json(await memoryService.listMemories(currentUser(req).id));
}

export async function deleteMemory(req: Request, res: Response): Promise<void> {
  await memoryService.deleteMemory(currentUser(req).id, parseId(req.params.id));
  res.status(204).end();
}

export async function clearMemories(req: Request, res: Response): Promise<void> {
  await memoryService.clearMemories(currentUser(req).id);
  res.status(204).end();
}
