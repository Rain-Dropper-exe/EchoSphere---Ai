// Express routers for managing server invites (/api/v1/servers/:serverId/invites)
// and redeeming invite codes (/api/v1/invites/:code/join).

import {
  CreateInviteRequestSchema,
  PERMISSIONS,
  type InviteResponse,
  type JoinInviteResponse,
  type ListInvitesResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission, requireServerMember } from '../../middleware/requireServer.js';
import {
  createInvite,
  joinByInviteCode,
  listInvites,
  revokeInvite,
} from './invites.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const serverInvitesRouter = Router({ mergeParams: true });
serverInvitesRouter.use(requireAuth, requireServerMember, requirePermission(PERMISSIONS.CreateInvite, 'CreateInvite'));

serverInvitesRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateInviteRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid invite options',
        ),
      );
      return;
    }
    const invite = await createInvite(
      req.serverMembership!.serverId,
      req.authUser!.id,
      parsed.data,
    );
    const body: InviteResponse = { invite };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

serverInvitesRouter.get('/', async (req, res, next) => {
  try {
    const invites = await listInvites(req.serverMembership!.serverId);
    const body: ListInvitesResponse = { invites };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serverInvitesRouter.delete('/:inviteId', async (req, res, next) => {
  try {
    await revokeInvite(req.serverMembership!.serverId, req.params.inviteId!);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

export const invitesRouter = Router();
invitesRouter.use(requireAuth);

invitesRouter.post('/:code/join', async (req, res, next) => {
  try {
    const server = await joinByInviteCode(req.params.code!, req.authUser!.id);
    const body: JoinInviteResponse = { server };
    res.json(body);
  } catch (err) {
    next(err);
  }
});
