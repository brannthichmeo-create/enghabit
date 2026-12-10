import { Router } from 'express';
import {
  UserRole,
  chatMessagesQuerySchema,
  chatSharedFilesQuerySchema,
  markChatReadSchema,
  sendChatMessageSchema,
  setChatBackgroundSchema,
  setChatReactionSchema,
} from '@enghabit/shared';
import { asyncHandler } from '../../common/middlewares/async-handler.js';
import { requireAuth, requireRole } from '../../common/middlewares/auth-guard.js';
import { validateBody, validateQuery } from '../../common/middlewares/validate.js';
import * as controller from './chat.controller.js';

/**
 * Tin nhắn chỉ dành cho người học — quản trị viên không có bạn bè trong hệ thống.
 * Cuộc trò chuyện gọi theo id người kia (xem chat.service).
 */
export const chatRoutes: Router = Router();
chatRoutes.use(requireAuth, requireRole(UserRole.USER));

chatRoutes.get('/conversations', asyncHandler(controller.conversations));
chatRoutes.get('/attachments/:id', asyncHandler(controller.attachment));
chatRoutes.get('/users/:userId', asyncHandler(controller.thread));
chatRoutes.get('/users/:userId/messages', validateQuery(chatMessagesQuerySchema), asyncHandler(controller.messages));
chatRoutes.post('/users/:userId/messages', validateBody(sendChatMessageSchema), asyncHandler(controller.send));
chatRoutes.post('/users/:userId/read', validateBody(markChatReadSchema), asyncHandler(controller.read));
chatRoutes.get('/users/:userId/files', validateQuery(chatSharedFilesQuerySchema), asyncHandler(controller.sharedFiles));
chatRoutes.put('/users/:userId/background', validateBody(setChatBackgroundSchema), asyncHandler(controller.background));
// Xoá PHÍA MÌNH (ẩn tin cũ), không xoá dữ liệu — nên là POST một hành động, không phải DELETE.
chatRoutes.post('/users/:userId/clear', asyncHandler(controller.clear));

// Thao tác trên một tin — gọi theo id tin. Quyền kiểm ở `resolveMessage` của service.
chatRoutes.put('/messages/:messageId/reaction', validateBody(setChatReactionSchema), asyncHandler(controller.react));
chatRoutes.delete('/messages/:messageId/reaction', asyncHandler(controller.unreact));
// Thu hồi: tin còn lại làm chỗ "đã thu hồi", không bị xoá dòng — nên là POST một hành động.
chatRoutes.post('/messages/:messageId/unsend', asyncHandler(controller.unsend));
chatRoutes.post('/messages/:messageId/hide', asyncHandler(controller.hide));
