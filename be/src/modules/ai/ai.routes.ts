import { Router } from 'express';
import { UserRole, aiChatRequestSchema, aiConversationQuerySchema } from '@enghabit/shared';
import { asyncHandler } from '../../common/middlewares/async-handler.js';
import { requireAuth, requireRole } from '../../common/middlewares/auth-guard.js';
import { validateBody, validateQuery } from '../../common/middlewares/validate.js';
import * as controller from './ai.controller.js';

export const aiRoutes: Router = Router();

/*
  Chỉ người học: trợ lý đọc dữ liệu HỌC TẬP của người hỏi, mà quản trị viên không có dữ
  liệu đó (xem CLAUDE.md > Quản trị viên KHÔNG có tính năng của người học). Cờ tính năng
  AI_ASSISTANT gắn ở chỗ mount trong app.ts như mọi module khác.
*/
aiRoutes.use(requireAuth, requireRole(UserRole.USER));

aiRoutes.get('/health', asyncHandler(controller.health));
aiRoutes.post('/chat', validateBody(aiChatRequestSchema), asyncHandler(controller.chat));
aiRoutes.post('/chat/stream', validateBody(aiChatRequestSchema), asyncHandler(controller.chatStream));

aiRoutes.get('/conversations', validateQuery(aiConversationQuerySchema), asyncHandler(controller.listConversations));
aiRoutes.get('/conversations/:id', asyncHandler(controller.getConversation));
// `DELETE /conversations` (xoá hết) khai trước `/:id` cho dễ đọc; Express vẫn phân biệt được.
aiRoutes.delete('/conversations', asyncHandler(controller.clearConversations));
aiRoutes.delete('/conversations/:id', asyncHandler(controller.deleteConversation));

aiRoutes.get('/memories', asyncHandler(controller.listMemories));
aiRoutes.delete('/memories', asyncHandler(controller.clearMemories));
aiRoutes.delete('/memories/:id', asyncHandler(controller.deleteMemory));
