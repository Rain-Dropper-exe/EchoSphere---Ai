// Express router for /api/v1/servers and membership management routes.
// Every server-scoped route runs requireAuth -> requireServerMember -> requirePermission.

import {
  ChangeMemberRoleRequestSchema,
  CreateServerRequestSchema,
  type CreateServerResponse,
  type ListMembersResponse,
  type ListServersResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission, requireServerMember } from '../../middleware/requireServer.js';
import {
  changeMemberRole,
  createServer,
  deleteServer,
  getServerDetail,
  kickMember,
  leaveServer,
  listServerMembers,
  listUserServers,
} from './servers.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const serversRouter = Router();

serversRouter.use(requireAuth);

serversRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateServerRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid server name',
        ),
      );
      return;
    }
    const server = await createServer(req.authUser!.id, parsed.data);
    const body: CreateServerResponse = { server };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

serversRouter.get('/', async (req, res, next) => {
  try {
    const servers = await listUserServers(req.authUser!.id);
    const body: ListServersResponse = { servers };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serversRouter.get('/:serverId', requireServerMember, async (req, res, next) => {
  try {
    const server = await getServerDetail(req.serverMembership!.serverId, req.serverMembership!.role);
    res.json({ server });
  } catch (err) {
    next(err);
  }
});

serversRouter.delete(
  '/:serverId',
  requireServerMember,
  requirePermission('server:delete'),
  async (req, res, next) => {
    try {
      await deleteServer(req.serverMembership!.serverId);
      res.status(HTTP_NO_CONTENT).send();
    } catch (err) {
      next(err);
    }
  },
);

serversRouter.get('/:serverId/members', requireServerMember, async (req, res, next) => {
  try {
    const members = await listServerMembers(req.serverMembership!.serverId);
    const body: ListMembersResponse = { members };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serversRouter.post('/:serverId/leave', requireServerMember, async (req, res, next) => {
  try {
    await leaveServer(
      req.serverMembership!.serverId,
      req.authUser!.id,
      req.serverMembership!.role,
    );
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

serversRouter.delete(
  '/:serverId/members/:userId',
  requireServerMember,
  requirePermission('member:kick'),
  async (req, res, next) => {
    try {
      await kickMember(
        req.serverMembership!.serverId,
        req.authUser!.id,
        req.serverMembership!.role,
        req.params.userId!,
      );
      res.status(HTTP_NO_CONTENT).send();
    } catch (err) {
      next(err);
    }
  },
);

serversRouter.patch(
  '/:serverId/members/:userId/role',
  requireServerMember,
  requirePermission('member:change_role'),
  async (req, res, next) => {
    try {
      const parsed = ChangeMemberRoleRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        next(
          new AppError(
            HTTP_BAD_REQUEST,
            'VALIDATION_ERROR',
            parsed.error.issues[0]?.message ?? 'Invalid role',
          ),
        );
        return;
      }
      const member = await changeMemberRole(
        req.serverMembership!.serverId,
        req.params.userId!,
        parsed.data,
      );
      res.json({ member });
    } catch (err) {
      next(err);
    }
  },
);
