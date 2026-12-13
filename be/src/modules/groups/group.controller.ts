import type { Request, Response } from 'express';
import {
  GroupMemberRole,
  groupDocumentQuerySchema,
  groupSearchSchema,
  type AddMemberInput,
  type CreateGroupInput,
  type JoinGroupInput,
  type RejectJoinRequestInput,
  type UpdateProfileCoverInput,
  type ShareStudySetInput,
  type UpdateGroupInput,
  type UpdateMemberRoleInput,
} from '@enghabit/shared';
import { currentUser } from '../../common/middlewares/auth-guard.js';
import { getValidatedQuery } from '../../common/middlewares/validate.js';
import { BadRequestError } from '../../common/errors/app-error.js';
import * as groupService from './group.service.js';
import { getGroupCover } from './group.cover.js';
import { sendProfileCover } from '../auth/profile-cover.js';

/** Controller chỉ nhận request / trả response — nghiệp vụ nằm ở service. */

export async function listMine(req: Request, res: Response): Promise<void> {
  res.json(await groupService.listMyGroups(currentUser(req).id));
}

export async function search(req: Request, res: Response): Promise<void> {
  res.json(
    await groupService.searchPublicGroups(currentUser(req).id, getValidatedQuery(req, groupSearchSchema)),
  );
}

export async function findByCode(req: Request, res: Response): Promise<void> {
  const code = req.params.code ?? '';
  if (!/^\d{8}$/.test(code)) throw new BadRequestError('Mã nhóm gồm đúng 8 chữ số');
  res.json(await groupService.findByCode(currentUser(req).id, code));
}

export async function detail(req: Request, res: Response): Promise<void> {
  res.json(await groupService.getGroupDetail(parseId(req.params.id), currentUser(req).id));
}

export async function create(req: Request, res: Response): Promise<void> {
  res.status(201).json(await groupService.createGroup(currentUser(req).id, req.body as CreateGroupInput));
}

export async function update(req: Request, res: Response): Promise<void> {
  res.json(
    await groupService.updateGroup(parseId(req.params.id), currentUser(req).id, req.body as UpdateGroupInput),
  );
}

export async function remove(req: Request, res: Response): Promise<void> {
  await groupService.deleteGroup(parseId(req.params.id), currentUser(req).id);
  res.status(204).send();
}

export async function join(req: Request, res: Response): Promise<void> {
  const { message } = (req.body ?? {}) as JoinGroupInput;
  res.json(await groupService.requestJoin(parseId(req.params.id), currentUser(req).id, message));
}

export async function getCover(req: Request, res: Response): Promise<void> {
  const code = typeof req.query.code === 'string' && /^\d{8}$/.test(req.query.code) ? req.query.code : null;
  const cover = await getGroupCover(parseId(req.params.id), currentUser(req).id, code);
  // URL mang `?v=<updatedAt>` nên cache dài hạn được, đúng như ảnh bìa hồ sơ người khác.
  sendProfileCover(res, cover, true);
}

export async function updateCover(req: Request, res: Response): Promise<void> {
  const { dataUrl } = req.body as UpdateProfileCoverInput;
  await groupService.setCover(parseId(req.params.id), currentUser(req).id, dataUrl);
  res.status(204).send();
}

export async function removeCover(req: Request, res: Response): Promise<void> {
  await groupService.clearCover(parseId(req.params.id), currentUser(req).id);
  res.status(204).send();
}

export async function cancelJoin(req: Request, res: Response): Promise<void> {
  await groupService.cancelJoinRequest(parseId(req.params.id), currentUser(req).id);
  res.status(204).send();
}

export async function leave(req: Request, res: Response): Promise<void> {
  await groupService.leaveGroup(parseId(req.params.id), currentUser(req).id);
  res.status(204).send();
}

export async function approve(req: Request, res: Response): Promise<void> {
  await groupService.decideRequest(
    parseId(req.params.id),
    parseId(req.params.userId),
    currentUser(req).id,
    true,
  );
  res.status(204).send();
}

export async function reject(req: Request, res: Response): Promise<void> {
  const { reason } = req.body as RejectJoinRequestInput;
  await groupService.decideRequest(
    parseId(req.params.id),
    parseId(req.params.userId),
    currentUser(req).id,
    false,
    reason,
  );
  res.status(204).send();
}

export async function listMyRequests(req: Request, res: Response): Promise<void> {
  res.json(await groupService.listMyJoinRequests(currentUser(req).id));
}

export async function addMember(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json(
      await groupService.addMember(parseId(req.params.id), currentUser(req).id, req.body as AddMemberInput),
    );
}

export async function updateRole(req: Request, res: Response): Promise<void> {
  const { role } = req.body as UpdateMemberRoleInput;
  await groupService.updateMemberRole(
    parseId(req.params.id),
    parseId(req.params.userId),
    currentUser(req).id,
    role as GroupMemberRole,
  );
  res.status(204).send();
}

export async function removeMember(req: Request, res: Response): Promise<void> {
  await groupService.removeMember(
    parseId(req.params.id),
    parseId(req.params.userId),
    currentUser(req).id,
  );
  res.status(204).send();
}

// --- Đề cập, tài liệu và bộ thẻ của nhóm ---

export async function mentionTargets(req: Request, res: Response): Promise<void> {
  res.json(await groupService.listMentionTargets(parseId(req.params.id), currentUser(req).id));
}

export async function documents(req: Request, res: Response): Promise<void> {
  res.json(
    await groupService.listDocuments(
      parseId(req.params.id),
      currentUser(req).id,
      getValidatedQuery(req, groupDocumentQuerySchema),
    ),
  );
}

export async function studySets(req: Request, res: Response): Promise<void> {
  res.json(await groupService.listStudySets(parseId(req.params.id), currentUser(req).id));
}

export async function shareStudySet(req: Request, res: Response): Promise<void> {
  res
    .status(201)
    .json(
      await groupService.shareStudySet(
        parseId(req.params.id),
        currentUser(req).id,
        req.body as ShareStudySetInput,
      ),
    );
}

export async function unshareStudySet(req: Request, res: Response): Promise<void> {
  await groupService.unshareStudySet(
    parseId(req.params.id),
    parseId(req.params.setId),
    currentUser(req).id,
  );
  res.status(204).send();
}

function parseId(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequestError('ID không hợp lệ');
  return id;
}
