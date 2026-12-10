import { Router } from 'express';
import {
  changePasswordSchema,
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  registerSchema,
  updateAvatarSchema,
  updateProfileCoverSchema,
  updateProfileSchema,
} from '@enghabit/shared';
import { asyncHandler } from '../../common/middlewares/async-handler.js';
import { requireAuth } from '../../common/middlewares/auth-guard.js';
import { validateBody } from '../../common/middlewares/validate.js';
import * as controller from './auth.controller.js';

export const authRoutes: Router = Router();

authRoutes.post('/register', validateBody(registerSchema), asyncHandler(controller.register));
authRoutes.post('/login', validateBody(loginSchema), asyncHandler(controller.login));
authRoutes.post('/refresh', asyncHandler(controller.refresh));
authRoutes.post('/logout', asyncHandler(controller.logout));

// Quên mật khẩu — KHÔNG có `requireAuth`, vì người dùng đang không vào được tài khoản.
// Cả hai endpoint đều chỉ nhận email hoặc tên tài khoản; xem giới hạn an toàn của
// thiết kế này ở đầu `password-reset.service.ts` và trong docs/luong-quen-mat-khau.md.
authRoutes.post(
  '/password-reset/request',
  validateBody(passwordResetRequestSchema),
  asyncHandler(controller.requestPasswordReset),
);
authRoutes.post(
  '/password-reset/confirm',
  validateBody(passwordResetConfirmSchema),
  asyncHandler(controller.confirmPasswordReset),
);

authRoutes.get('/me', requireAuth, asyncHandler(controller.getMe));
authRoutes.patch('/me', requireAuth, validateBody(updateProfileSchema), asyncHandler(controller.updateMe));
// Ảnh đại diện: mọi vai trò đều đổi được ảnh của chính mình.
authRoutes.put(
  '/me/avatar',
  requireAuth,
  validateBody(updateAvatarSchema),
  asyncHandler(controller.updateAvatar),
);
authRoutes.delete('/me/avatar', requireAuth, asyncHandler(controller.removeAvatar));
// Ảnh bìa trang cá nhân: mọi vai trò, như ảnh đại diện. Ảnh đọc qua endpoint có token,
// không nhúng vào `/auth/me` (xem be/src/modules/auth/profile-cover.ts).
authRoutes.get('/me/cover', requireAuth, asyncHandler(controller.getCover));
authRoutes.put('/me/cover', requireAuth, validateBody(updateProfileCoverSchema), asyncHandler(controller.updateCover));
authRoutes.delete('/me/cover', requireAuth, asyncHandler(controller.removeCover));

authRoutes.post(
  '/me/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(controller.changePassword),
);
