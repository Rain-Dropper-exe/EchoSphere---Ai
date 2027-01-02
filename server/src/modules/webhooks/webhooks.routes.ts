// Express routers for server outgoing webhooks (/api/v1/servers/:serverId/webhooks)
// and dead-letter queue inspection (/api/v1/servers/:serverId/queues/dead-letter).

import {
  CreateWebhookRequestSchema,
  PERMISSIONS,
  type CreateWebhookResponse,
  type DeadLetterResponse,
  type FailedJobPublic,
  type ListWebhookDeliveriesResponse,
  type ListWebhooksResponse,
  type WebhookEventType,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { generateWebhookSecret } from '../../lib/webhooks.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission, requireServerMember } from '../../middleware/requireServer.js';
import { getNotificationsQueue, getWebhooksQueue } from '../../workers/queues.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const HTTP_NO_CONTENT = 204;

export const serverWebhooksRouter = Router({ mergeParams: true });
serverWebhooksRouter.use(requireAuth, requireServerMember, requirePermission(PERMISSIONS.ManageWebhooks, 'ManageWebhooks'));

serverWebhooksRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateWebhookRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid webhook configuration',
        ),
      );
      return;
    }

    const secret = generateWebhookSecret();
    const created = await prisma.webhook.create({
      data: {
        id: createId(),
        serverId: req.serverMembership!.serverId,
        url: parsed.data.url,
        secret,
        eventTypes: parsed.data.eventTypes,
        enabled: true,
      },
    });

    const body: CreateWebhookResponse = {
      webhook: {
        id: created.id,
        serverId: created.serverId,
        url: created.url,
        eventTypes: created.eventTypes as WebhookEventType[],
        enabled: created.enabled,
        createdAt: created.createdAt.toISOString(),
      },
      secret,
    };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

serverWebhooksRouter.get('/', async (req, res, next) => {
  try {
    const rows = await prisma.webhook.findMany({
      where: { serverId: req.serverMembership!.serverId },
      orderBy: { createdAt: 'desc' },
    });

    const body: ListWebhooksResponse = {
      webhooks: rows.map((w: {
        id: string;
        serverId: string;
        url: string;
        eventTypes: string[];
        enabled: boolean;
        createdAt: Date;
      }) => ({
        id: w.id,
        serverId: w.serverId,
        url: w.url,
        eventTypes: w.eventTypes as WebhookEventType[],
        enabled: w.enabled,
        createdAt: w.createdAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serverWebhooksRouter.delete('/:webhookId', async (req, res, next) => {
  try {
    const deleted = await prisma.webhook.deleteMany({
      where: { id: req.params.webhookId!, serverId: req.serverMembership!.serverId },
    });
    if (deleted.count === 0) {
      next(new AppError(HTTP_NOT_FOUND, 'WEBHOOK_NOT_FOUND', 'Webhook not found'));
      return;
    }
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

serverWebhooksRouter.get('/:webhookId/deliveries', async (req, res, next) => {
  try {
    const webhook = await prisma.webhook.findFirst({
      where: { id: req.params.webhookId!, serverId: req.serverMembership!.serverId },
      select: { id: true },
    });
    if (!webhook) {
      next(new AppError(HTTP_NOT_FOUND, 'WEBHOOK_NOT_FOUND', 'Webhook not found'));
      return;
    }

    const rows = await prisma.webhookDelivery.findMany({
      where: { webhookId: webhook.id },
      orderBy: { deliveredAt: 'desc' },
      take: 50,
    });

    const body: ListWebhookDeliveriesResponse = {
      deliveries: rows.map((d: {
        id: string;
        webhookId: string;
        eventType: string;
        attempt: number;
        statusCode: number | null;
        success: boolean;
        responseBody: string | null;
        deliveredAt: Date;
      }) => ({
        id: d.id,
        webhookId: d.webhookId,
        eventType: d.eventType,
        attempt: d.attempt,
        statusCode: d.statusCode,
        success: d.success,
        responseBody: d.responseBody,
        deliveredAt: d.deliveredAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

export const serverQueuesRouter = Router({ mergeParams: true });
serverQueuesRouter.use(requireAuth, requireServerMember, requirePermission(PERMISSIONS.ManageWebhooks, 'ManageWebhooks'));

serverQueuesRouter.get('/dead-letter', async (_req, res, next) => {
  try {
    const [notifFailed, webhookFailed] = await Promise.all([
      getNotificationsQueue().getFailed(0, 50),
      getWebhooksQueue().getFailed(0, 50),
    ]);

    const mapJob = (
      queue: 'notifications' | 'webhooks',
      job: {
        id?: string;
        name: string;
        attemptsMade: number;
        failedReason: string;
        timestamp: number;
      },
    ): FailedJobPublic => ({
      queue,
      id: job.id ?? 'unknown',
      name: job.name,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      timestamp: job.timestamp,
    });

    const body: DeadLetterResponse = {
      failedJobs: [
        ...notifFailed.map((j: { id?: string; name: string; attemptsMade: number; failedReason: string; timestamp: number }) => mapJob('notifications', j)),
        ...webhookFailed.map((j: { id?: string; name: string; attemptsMade: number; failedReason: string; timestamp: number }) => mapJob('webhooks', j)),
      ],
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});
