// Express routers for server-scoped channel routes (/api/v1/servers/:serverId/channels)
// and direct channel routes (/api/v1/channels/:channelId).

import {
  CreateChannelRequestSchema,
  PERMISSIONS,
  RenameChannelRequestSchema,
  ReorderChannelsRequestSchema,
  type ChannelResponse,
  type ListChannelsResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission, requireServerMember } from '../../middleware/requireServer.js';
import {
  createChannel,
  deleteChannel,
  listChannels,
  renameChannel,
  reorderChannels,
} from './channels.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const serverChannelsRouter = Router({ mergeParams: true });
serverChannelsRouter.use(requireAuth, requireServerMember);

serverChannelsRouter.get('/', async (req, res, next) => {
  try {
    const channels = await listChannels(req.serverMembership!.serverId);
    const body: ListChannelsResponse = { channels };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serverChannelsRouter.post('/', requirePermission(PERMISSIONS.ManageRooms, 'ManageRooms'), async (req, res, next) => {
  try {
    const parsed = CreateChannelRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid channel payload',
        ),
      );
      return;
    }
    const channel = await createChannel(req.serverMembership!.serverId, parsed.data);
    const body: ChannelResponse = { channel };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

serverChannelsRouter.post('/reorder', requirePermission(PERMISSIONS.ManageRooms, 'ManageRooms'), async (req, res, next) => {
  try {
    const parsed = ReorderChannelsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid reorder payload',
        ),
      );
      return;
    }
    const channels = await reorderChannels(req.serverMembership!.serverId, parsed.data.channelIds);
    const body: ListChannelsResponse = { channels };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

export const channelsRouter = Router();
channelsRouter.use(requireAuth);

channelsRouter.patch('/:channelId', async (req, res, next) => {
  try {
    const parsed = RenameChannelRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid channel name',
        ),
      );
      return;
    }
    const channel = await renameChannel(req.params.channelId!, req.authUser!.id, parsed.data);
    const body: ChannelResponse = { channel };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

channelsRouter.delete('/:channelId', async (req, res, next) => {
  try {
    await deleteChannel(req.params.channelId!, req.authUser!.id);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
