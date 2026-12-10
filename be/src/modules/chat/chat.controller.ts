import type { Request, Response } from 'express';
import {
  chatMessagesQuerySchema,
  chatSharedFilesQuerySchema,
  type MarkChatReadInput,
  type SendChatMessageInput,
  type SetChatBackgroundInput,
  type SetChatReactionInput,
} from '@enghabit/shared';
import { currentUser } from '../../common/middlewares/auth-guard.js';
import { getValidatedQuery } from '../../common/middlewares/validate.js';
import { BadRequestError } from '../../common/errors/app-error.js';
import * as chatService from './chat.service.js';

export async function conversations(req: Request, res: Response): Promise<void> {
  res.json(await chatService.listConversations(currentUser(req).id));
}

export async function thread(req: Request, res: Response): Promise<void> {
  res.json(await chatService.getThread(currentUser(req).id, parseId(req.params.userId)));
}

export async function messages(req: Request, res: Response): Promise<void> {
  const { before } = getValidatedQuery(req, chatMessagesQuerySchema);
  res.json(await chatService.listMessages(currentUser(req).id, parseId(req.params.userId), before));
}

/** Trả MẢNG tin: mỗi tệp một tin, chữ là tin cuối (xem chat.service.sendMessage). */
export async function send(req: Request, res: Response): Promise<void> {
  const messages = await chatService.sendMessage(
    currentUser(req).id,
    parseId(req.params.userId),
    req.body as SendChatMessageInput,
  );
  res.status(201).json(messages);
}

export async function read(req: Request, res: Response): Promise<void> {
  const { messageId } = req.body as MarkChatReadInput;
  await chatService.markRead(currentUser(req).id, parseId(req.params.userId), messageId);
  res.status(204).send();
}

export async function sharedFiles(req: Request, res: Response): Promise<void> {
  const { kind } = getValidatedQuery(req, chatSharedFilesQuerySchema);
  res.json(await chatService.listSharedFiles(currentUser(req).id, parseId(req.params.userId), kind));
}

export async function background(req: Request, res: Response): Promise<void> {
  const { background: value } = req.body as SetChatBackgroundInput;
  await chatService.setBackground(currentUser(req).id, parseId(req.params.userId), value);
  res.status(204).send();
}

export async function clear(req: Request, res: Response): Promise<void> {
  await chatService.clearConversation(currentUser(req).id, parseId(req.params.userId));
  res.status(204).send();
}

export async function react(req: Request, res: Response): Promise<void> {
  const { reaction } = req.body as SetChatReactionInput;
  res.json(await chatService.setReaction(currentUser(req).id, parseId(req.params.messageId), reaction));
}

export async function unreact(req: Request, res: Response): Promise<void> {
  res.json(await chatService.setReaction(currentUser(req).id, parseId(req.params.messageId), null));
}

export async function unsend(req: Request, res: Response): Promise<void> {
  await chatService.unsendMessage(currentUser(req).id, parseId(req.params.messageId));
  res.status(204).send();
}

export async function hide(req: Request, res: Response): Promise<void> {
  await chatService.hideMessage(currentUser(req).id, parseId(req.params.messageId));
  res.status(204).send();
}

/**
 * Trả nội dung tệp — cùng bộ header an toàn với tệp đính kèm Cộng đồng
 * (xem community.controller.attachment): kiểu đã lưu, nosniff, tệp không phải ảnh
 * chỉ tải về, tên tệp mã hoá RFC 5987.
 */
export async function attachment(req: Request, res: Response): Promise<void> {
  const file = await chatService.getAttachmentContent(currentUser(req).id, parseId(req.params.id));
  const asciiName = file.fileName.replace(/[^\x20-\x7E]/g, '_');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `${file.isImage ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
  );
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(file.data);
}

function parseId(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequestError('ID không hợp lệ');
  return id;
}
