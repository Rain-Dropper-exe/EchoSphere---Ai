// Express routers for P5 messaging upgrades:
// - Pinned messages (`/api/v1/channels/:channelId/pins`)
// - Threads (`/api/v1/channels/:channelId/threads` & `/api/v1/threads/:threadId/*`)
// - SSRF-safe link previews (`/api/v1/link-preview?url=...`) cached in Redis

import {
  CreateThreadRequestSchema,
  PERMISSIONS,
  type LinkPreview,
  type ListPinsResponse,
  type ListThreadsResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';
import { redisKeys } from '../../lib/redisKeys.js';
import { fetchSafeLinkPreview } from '../../lib/ssrf.js';
import { hashTokenSecret } from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { hasMemberPermission } from '../../middleware/requireServer.js';
import { assertCanAccessChannel } from '../messages/messages.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const LINK_PREVIEW_CACHE_TTL_SECONDS = 3600; // 1 hour

// --- Pins ---

export const channelPinsRouter = Router({ mergeParams: true });
channelPinsRouter.use(requireAuth);

channelPinsRouter.get('/', async (req, res, next) => {
  try {
    const channelId = (req.params as { channelId: string }).channelId;
    await assertCanAccessChannel(channelId, req.authUser!.id);

    const rows = await prisma.message.findMany({
      where: { channelId, deletedAt: null, pinnedAt: { not: null } },
      orderBy: { pinnedAt: 'desc' },
      include: { author: { select: { username: true } } },
    });

    const body: ListPinsResponse = {
      pins: rows.map((m) => ({
        id: m.id,
        channelId: m.channelId,
        authorId: m.authorId,
        authorUsername: m.author.username,
        content: m.content,
        pinnedAt: m.pinnedAt!.toISOString(),
        pinnedById: m.pinnedById,
        createdAt: m.createdAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

channelPinsRouter.post('/:messageId', async (req, res, next) => {
  try {
    const { channelId, messageId } = req.params as { channelId: string; messageId: string };
    const access = await assertCanAccessChannel(channelId, req.authUser!.id);

    if (access.serverId) {
      const canPin = await hasMemberPermission(
        access.serverId,
        req.authUser!.id,
        PERMISSIONS.ManageMessages,
        channelId,
      );
      if (!canPin) {
        next(new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'You do not have permission to pin messages'));
        return;
      }
    }

    const updated = await prisma.message.updateMany({
      where: { id: messageId, channelId, deletedAt: null },
      data: { pinnedAt: new Date(), pinnedById: req.authUser!.id },
    });
    if (updated.count === 0) {
      next(new AppError(HTTP_NOT_FOUND, 'MESSAGE_NOT_FOUND', 'Message not found'));
      return;
    }
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

channelPinsRouter.delete('/:messageId', async (req, res, next) => {
  try {
    const { channelId, messageId } = req.params as { channelId: string; messageId: string };
    const access = await assertCanAccessChannel(channelId, req.authUser!.id);

    if (access.serverId) {
      const canUnpin = await hasMemberPermission(
        access.serverId,
        req.authUser!.id,
        PERMISSIONS.ManageMessages,
        channelId,
      );
      if (!canUnpin) {
        next(new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'You do not have permission to unpin messages'));
        return;
      }
    }

    await prisma.message.updateMany({
      where: { id: messageId, channelId },
      data: { pinnedAt: null, pinnedById: null },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

// --- Threads ---

export const channelThreadsRouter = Router({ mergeParams: true });
channelThreadsRouter.use(requireAuth);

channelThreadsRouter.get('/', async (req, res, next) => {
  try {
    const channelId = (req.params as { channelId: string }).channelId;
    await assertCanAccessChannel(channelId, req.authUser!.id);

    const rows = await prisma.thread.findMany({
      where: { channelId },
      orderBy: { createdAt: 'desc' },
    });

    const body: ListThreadsResponse = {
      threads: rows.map((t) => ({
        id: t.id,
        channelId: t.channelId,
        parentMessageId: t.parentMessageId,
        name: t.name,
        createdById: t.createdById,
        archivedAt: t.archivedAt ? t.archivedAt.toISOString() : null,
        createdAt: t.createdAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

channelThreadsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateThreadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'parentMessageId and name required'));
      return;
    }

    const channelId = (req.params as { channelId: string }).channelId;
    await assertCanAccessChannel(channelId, req.authUser!.id);

    const parent = await prisma.message.findFirst({
      where: { id: parsed.data.parentMessageId, channelId, deletedAt: null },
      select: { id: true },
    });
    if (!parent) {
      next(new AppError(HTTP_NOT_FOUND, 'MESSAGE_NOT_FOUND', 'Parent message not found'));
      return;
    }

    const thread = await prisma.thread.create({
      data: {
        id: createId(),
        channelId,
        parentMessageId: parsed.data.parentMessageId,
        name: parsed.data.name,
        createdById: req.authUser!.id,
        members: { create: { userId: req.authUser!.id } },
      },
    });

    res.status(HTTP_CREATED).json({
      thread: {
        id: thread.id,
        channelId: thread.channelId,
        parentMessageId: thread.parentMessageId,
        name: thread.name,
        createdById: thread.createdById,
        archivedAt: thread.archivedAt ? thread.archivedAt.toISOString() : null,
        createdAt: thread.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

export const threadsRouter = Router();
threadsRouter.use(requireAuth);

threadsRouter.post('/:threadId/archive', async (req, res, next) => {
  try {
    const thread = await prisma.thread.findUnique({ where: { id: req.params.threadId! } });
    if (!thread) {
      next(new AppError(HTTP_NOT_FOUND, 'THREAD_NOT_FOUND', 'Thread not found'));
      return;
    }
    const access = await assertCanAccessChannel(thread.channelId, req.authUser!.id);
    if (thread.createdById !== req.authUser!.id && access.serverId) {
      const canArchive = await hasMemberPermission(
        access.serverId,
        req.authUser!.id,
        PERMISSIONS.ManageMessages,
        thread.channelId,
      );
      if (!canArchive) {
        next(new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'Not allowed to archive this thread'));
        return;
      }
    }

    await prisma.thread.update({
      where: { id: thread.id },
      data: { archivedAt: thread.archivedAt ? null : new Date() },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

threadsRouter.post('/:threadId/follow', async (req, res, next) => {
  try {
    const thread = await prisma.thread.findUnique({ where: { id: req.params.threadId! } });
    if (!thread) {
      next(new AppError(HTTP_NOT_FOUND, 'THREAD_NOT_FOUND', 'Thread not found'));
      return;
    }
    await assertCanAccessChannel(thread.channelId, req.authUser!.id);

    await prisma.threadMember.upsert({
      where: { threadId_userId: { threadId: thread.id, userId: req.authUser!.id } },
      create: { threadId: thread.id, userId: req.authUser!.id },
      update: {},
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

// --- SSRF-safe Link Preview ---

export const linkPreviewRouter = Router();
linkPreviewRouter.use(requireAuth);

linkPreviewRouter.get('/', async (req, res, next) => {
  try {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Query parameter url is required'));
      return;
    }

    const cacheKey = redisKeys.linkPreview(hashTokenSecret(rawUrl));
    const cached = await redis.get(cacheKey).catch(() => null);
    if (cached) {
      res.json({ preview: JSON.parse(cached) as LinkPreview });
      return;
    }

    try {
      const preview = await fetchSafeLinkPreview(rawUrl);
      await redis.set(cacheKey, JSON.stringify(preview), 'EX', LINK_PREVIEW_CACHE_TTL_SECONDS).catch(() => undefined);
      res.json({ preview });
    } catch (err) {
      const code = err instanceof Error ? err.message : 'PREVIEW_FAILED';
      next(new AppError(HTTP_BAD_REQUEST, code, 'URL is not allowed or could not be previewed'));
    }
  } catch (err) {
    next(err);
  }
});
