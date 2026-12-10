import { Router } from 'express';
import { UserRole, friendDiscoverySchema, friendSearchSchema, type FriendDiscoveryInput } from '@enghabit/shared';
import { asyncHandler } from '../../common/middlewares/async-handler.js';
import { currentUser, requireAuth, requireRole } from '../../common/middlewares/auth-guard.js';
import { validateBody, validateQuery } from '../../common/middlewares/validate.js';
import { getValidatedQuery } from '../../common/middlewares/validate.js';
import * as service from './friends.service.js';
import { sendProfileCover } from '../auth/profile-cover.js';

export const friendsRoutes: Router = Router();
friendsRoutes.use(requireAuth, requireRole(UserRole.USER));

friendsRoutes.get('/', asyncHandler(async (req, res) => {
  res.json(await service.listFriends(currentUser(req).id, typeof req.query.search === 'string' ? req.query.search : ''));
}));
friendsRoutes.get('/search', validateQuery(friendSearchSchema), asyncHandler(async (req, res) => {
  const { publicId } = getValidatedQuery(req, friendSearchSchema);
  res.json(await service.searchPublicId(currentUser(req).id, publicId));
}));
// Gợi ý kết bạn ở tab Tìm bạn + công tắc "cho người khác tìm thấy tôi" của người xem.
friendsRoutes.get('/discovery', asyncHandler(async (req, res) => {
  res.json(await service.getDiscovery(currentUser(req).id));
}));
friendsRoutes.put('/discovery', validateBody(friendDiscoverySchema), asyncHandler(async (req, res) => {
  await service.setDiscovery(currentUser(req).id, (req.body as FriendDiscoveryInput).enabled);
  res.status(204).send();
}));
friendsRoutes.get('/users/:publicId/profile', asyncHandler(async (req, res) => {
  res.json(await service.getProfile(currentUser(req).id, req.params.publicId ?? ''));
}));
friendsRoutes.get('/users/:publicId/cover', asyncHandler(async (req, res) => {
  sendProfileCover(res, await service.getProfileCoverByPublicId(req.params.publicId ?? ''), true);
}));
friendsRoutes.post('/requests/:publicId', asyncHandler(async (req, res) => {
  res.status(201).json(await service.sendRequest(currentUser(req).id, req.params.publicId ?? ''));
}));
friendsRoutes.post('/requests/:id/accept', asyncHandler(async (req, res) => {
  await service.acceptRequest(currentUser(req).id, Number(req.params.id));
  res.status(204).send();
}));
friendsRoutes.delete('/requests/:id', asyncHandler(async (req, res) => {
  await service.removeRequest(currentUser(req).id, Number(req.params.id));
  res.status(204).send();
}));
friendsRoutes.delete('/:userId', asyncHandler(async (req, res) => {
  await service.removeFriend(currentUser(req).id, Number(req.params.userId));
  res.status(204).send();
}));
