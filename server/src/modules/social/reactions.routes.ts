// Express routers for message reactions (/api/v1/messages/:messageId/reactions)
// and per-channel read state (/api/v1/read-states, /api/v1/channels/:channelId/read).

import {
  MarkReadRequestSchema,
  ToggleReactionRequestSchema,
  type ListReadStatesResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { emitDomainEventSafely } from '../../events/eventBus.js';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertCanAccessChannel } from '../messages/messages.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_NO_CONTENT = 204;

export const messageReactionsRouter = Router({ mergeParams: true });
messageReactionsRouter.use(requireAuth);

messageReactionsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = ToggleReactionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Emoji is required'));
      return;
    }

    const messageId = (req.params as { messageId: string }).messageId;
    const msg = await prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true, deletedAt: true },
    });
    if (!msg || msg.deletedAt !== null) {
      next(new AppError(HTTP_NOT_FOUND, 'MESSAGE_NOT_FOUND', 'Message not found'));
      return;
    }

    await assertCanAccessChannel(msg.channelId, req.authUser!.id);

    await prisma.reaction.upsert({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId: req.authUser!.id,
          emoji: parsed.data.emoji,
        },
      },
      create: {
        id: createId(),
        messageId,
        userId: req.authUser!.id,
        emoji: parsed.data.emoji,
      },
      update: {},
    });

    emitDomainEventSafely({
      type: 'reaction.added',
      occurredAt: new Date().toISOString(),
      payload: {
        channelId: msg.channelId,
        messageId,
        userId: req.authUser!.id,
        emoji: parsed.data.emoji,
      },
    });

    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

messageReactionsRouter.delete('/:emoji', async (req, res, next) => {
  try {
    const { messageId, emoji: rawEmoji } = req.params as { messageId: string; emoji: string };
    const emoji = decodeURIComponent(rawEmoji);

    const msg = await prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true, deletedAt: true },
    });
    if (!msg || msg.deletedAt !== null) {
      next(new AppError(HTTP_NOT_FOUND, 'MESSAGE_NOT_FOUND', 'Message not found'));
      return;
    }

    await assertCanAccessChannel(msg.channelId, req.authUser!.id);

    await prisma.reaction.deleteMany({
      where: { messageId, userId: req.authUser!.id, emoji },
    });

    emitDomainEventSafely({
      type: 'reaction.removed',
      occurredAt: new Date().toISOString(),
      payload: {
        channelId: msg.channelId,
        messageId,
        userId: req.authUser!.id,
        emoji,
      },
    });

    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

export const readStatesRouter = Router();
readStatesRouter.use(requireAuth);

readStatesRouter.get('/', async (req, res, next) => {
  try {
    const rows = await prisma.readState.findMany({
      where: { userId: req.authUser!.id },
    });
    const body: ListReadStatesResponse = {
      readStates: rows.map((r: {
        channelId: string;
        lastReadMessageId: string;
        lastReadAt: Date;
      }) => ({
        channelId: r.channelId,
        lastReadMessageId: r.lastReadMessageId,
        lastReadAt: r.lastReadAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

export const channelReadRouter = Router({ mergeParams: true });
channelReadRouter.use(requireAuth);

channelReadRouter.put('/', async (req, res, next) => {
  try {
    const parsed = MarkReadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'lastReadMessageId is required'));
      return;
    }

    const channelId = (req.params as { channelId: string }).channelId;
    await assertCanAccessChannel(channelId, req.authUser!.id);

    await prisma.readState.upsert({
      where: {
        userId_channelId: { userId: req.authUser!.id, channelId },
      },
      create: {
        userId: req.authUser!.id,
        channelId,
        lastReadMessageId: parsed.data.lastReadMessageId,
        lastReadAt: new Date(),
      },
      update: {
        lastReadMessageId: parsed.data.lastReadMessageId,
        lastReadAt: new Date(),
      },
    });

    emitDomainEventSafely({
      type: 'read_state.updated',
      occurredAt: new Date().toISOString(),
      payload: {
        userId: req.authUser!.id,
        channelId,
        lastReadMessageId: parsed.data.lastReadMessageId,
      },
    });

    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
