// Express router for user notifications (/api/v1/notifications).
// Mention notifications are created asynchronously by the BullMQ worker.

import type { ListNotificationsResponse, NotificationType } from '@echosphere/shared';
import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';

const HTTP_NOT_FOUND = 404;
const HTTP_NO_CONTENT = 204;
const NOTIFICATION_PAGE_LIMIT = 50;

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const rows = await prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: NOTIFICATION_PAGE_LIMIT,
    });
    const unreadCount = await prisma.notification.count({
      where: { userId, readAt: null },
    });

    const body: ListNotificationsResponse = {
      notifications: rows.map((n: {
        id: string;
        userId: string;
        serverId: string;
        channelId: string;
        messageId: string;
        type: string;
        excerpt: string;
        readAt: Date | null;
        createdAt: Date;
      }) => ({
        id: n.id,
        userId: n.userId,
        serverId: n.serverId,
        channelId: n.channelId,
        messageId: n.messageId,
        type: n.type as NotificationType,
        excerpt: n.excerpt,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.authUser!.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:notificationId/read', async (req, res, next) => {
  try {
    const updated = await prisma.notification.updateMany({
      where: { id: req.params.notificationId!, userId: req.authUser!.id },
      data: { readAt: new Date() },
    });
    if (updated.count === 0) {
      next(new AppError(HTTP_NOT_FOUND, 'NOTIFICATION_NOT_FOUND', 'Notification not found'));
      return;
    }
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
