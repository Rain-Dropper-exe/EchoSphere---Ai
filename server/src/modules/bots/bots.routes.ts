// Express router for managing server bots (/api/v1/servers/:serverId/bots).
// Requires OWNER or ADMIN role via `bot:manage` permission.

import {
  CreateBotRequestSchema,
  PERMISSIONS,
  type CreateBotResponse,
  type ListBotsResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission, requireServerMember } from '../../middleware/requireServer.js';
import { createBot, listBots, revokeBot } from './bots.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const serverBotsRouter = Router({ mergeParams: true });
serverBotsRouter.use(requireAuth, requireServerMember, requirePermission(PERMISSIONS.ManageWebhooks, 'ManageWebhooks'));

serverBotsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateBotRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid bot configuration',
        ),
      );
      return;
    }
    const result = await createBot(req.serverMembership!.serverId, parsed.data);
    const body: CreateBotResponse = result;
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

serverBotsRouter.get('/', async (req, res, next) => {
  try {
    const bots = await listBots(req.serverMembership!.serverId);
    const body: ListBotsResponse = { bots };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serverBotsRouter.delete('/:botId', async (req, res, next) => {
  try {
    await revokeBot(req.serverMembership!.serverId, req.params.botId!);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
