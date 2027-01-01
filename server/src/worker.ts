// Standalone BullMQ worker process (runs in its own container alongside the API server).
// 1. Consumes domain events from the Redis Stream ("events") and enqueues:
//    - mention notifications (`notifications` queue) on `message.created`
//    - outgoing webhook deliveries (`webhooks` queue) for matching server webhooks
// 2. Executes both BullMQ workers with exponential backoff retries.
// 3. Records every webhook HTTP attempt in `WebhookDelivery`.

import type { DomainEvent } from '@echosphere/shared';
import { Worker, type Job } from 'bullmq';
import { emitDomainEventSafely, startEventConsumer, stopEventConsumer } from './events/eventBus.js';
import { createId } from './lib/id.js';
import { logger } from './lib/logger.js';
import { parseMentions } from './lib/mentions.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import {
  signWebhookPayload,
  WEBHOOK_DELIVERY_HEADER,
  WEBHOOK_EVENT_HEADER,
  WEBHOOK_SIGNATURE_HEADER,
} from './lib/webhooks.js';
import {
  closeQueues,
  getBullRedisConnection,
  getNotificationsQueue,
  getWebhooksQueue,
  QUEUE_NAMES,
  type NotificationJobData,
  type WebhookDeliveryJobData,
} from './workers/queues.js';

const WEBHOOK_TIMEOUT_MS = 10_000;
const EXCERPT_MAX_LENGTH = 160;
const RESPONSE_BODY_MAX_LENGTH = 500;

async function processNotificationJob(job: Job<NotificationJobData>): Promise<void> {
  const { serverId, channelId, messageId, authorId, content } = job.data;
  const parsed = parseMentions(content);

  if (!parsed.hasEveryone && parsed.usernames.length === 0) {
    return;
  }

  const members = await prisma.serverMember.findMany({
    where: { serverId },
    include: {
      user: { select: { id: true, username: true } },
    },
  });

  const lowerTargets = new Set(parsed.usernames.map((u) => u.toLowerCase()));
  const excerpt = content.slice(0, EXCERPT_MAX_LENGTH);

  for (const member of members) {
    if (member.userId === authorId) continue;
    const isDirectMention = lowerTargets.has(member.user.username.toLowerCase());
    if (!parsed.hasEveryone && !isDirectMention) continue;

    const notificationType: 'mention' | 'everyone' = isDirectMention ? 'mention' : 'everyone';
    const notificationId = createId();

    await prisma.notification.create({
      data: {
        id: notificationId,
        userId: member.userId,
        serverId,
        channelId,
        messageId,
        type: notificationType,
        excerpt,
      },
    });

    emitDomainEventSafely({
      type: 'notification.created',
      occurredAt: new Date().toISOString(),
      payload: {
        userId: member.userId,
        notificationId,
        serverId,
        channelId,
        messageId,
        notificationType,
        excerpt,
      },
    });
  }
}

async function processWebhookJob(job: Job<WebhookDeliveryJobData>): Promise<void> {
  const { webhookId, url, secret, event } = job.data;
  const deliveryId = createId();
  const payload = JSON.stringify(event);
  const signature = signWebhookPayload(payload, secret);
  const attempt = job.attemptsMade + 1;

  let statusCode: number | null = null;
  let responseBody: string | null = null;
  let success = false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [WEBHOOK_SIGNATURE_HEADER]: signature,
        [WEBHOOK_EVENT_HEADER]: event.type,
        [WEBHOOK_DELIVERY_HEADER]: deliveryId,
      },
      body: payload,
      signal: controller.signal,
    });
    clearTimeout(timer);

    statusCode = res.status;
    responseBody = (await res.text()).slice(0, RESPONSE_BODY_MAX_LENGTH);
    success = res.ok;
  } catch (err) {
    responseBody = err instanceof Error ? err.message : 'Network error';
    success = false;
  }

  await prisma.webhookDelivery.create({
    data: {
      id: deliveryId,
      webhookId,
      eventType: event.type,
      attempt,
      statusCode,
      success,
      responseBody,
    },
  });

  if (!success) {
    // Throwing tells BullMQ to retry with exponential backoff (up to `attempts: 5`).
    throw new Error(`Webhook delivery failed with status ${statusCode ?? 'NETWORK_ERROR'}`);
  }
}

function getServerIdFromEvent(event: DomainEvent): string | null {
  switch (event.type) {
    case 'message.created':
    case 'message.updated':
    case 'message.deleted':
    case 'channel.deleted':
    case 'member.joined':
    case 'member.left':
    case 'command.invoked':
      return event.payload.serverId;
    case 'channel.created':
    case 'channel.updated':
      return event.payload.channel.serverId;
    case 'notification.created':
    case 'reaction.added':
    case 'reaction.removed':
    case 'read_state.updated':
      return null;
  }
}

async function handleStreamEvent(event: DomainEvent): Promise<void> {
  if (event.type === 'message.created') {
    const parsed = parseMentions(event.payload.message.content);
    if (parsed.hasEveryone || parsed.usernames.length > 0) {
      await getNotificationsQueue().add('process-mentions', {
        serverId: event.payload.serverId,
        channelId: event.payload.message.channelId,
        messageId: event.payload.message.id,
        authorId: event.payload.message.authorId,
        content: event.payload.message.content,
      });
    }
  }

  const serverId = getServerIdFromEvent(event);
  if (!serverId) return;

  const webhooks = await prisma.webhook.findMany({
    where: {
      serverId,
      enabled: true,
      eventTypes: { has: event.type },
    },
  });

  for (const wh of webhooks) {
    await getWebhooksQueue().add(`deliver-${event.type}`, {
      webhookId: wh.id,
      url: wh.url,
      secret: wh.secret,
      event,
    });
  }
}

const connection = getBullRedisConnection();

const notificationsWorker = new Worker<NotificationJobData>(
  QUEUE_NAMES.NOTIFICATIONS,
  processNotificationJob,
  { connection },
);

const webhooksWorker = new Worker<WebhookDeliveryJobData>(
  QUEUE_NAMES.WEBHOOKS,
  processWebhookJob,
  { connection },
);

notificationsWorker.on('failed', (job: Job<NotificationJobData> | undefined, err: Error) => {
  logger.warn({ jobId: job?.id, err: err.message }, 'Notification job failed');
});

webhooksWorker.on('failed', (job: Job<WebhookDeliveryJobData> | undefined, err: Error) => {
  logger.warn({ jobId: job?.id, attempts: job?.attemptsMade, err: err.message }, 'Webhook job failed');
});

startEventConsumer((event) => {
  handleStreamEvent(event).catch((err: unknown) => {
    logger.warn({ err, eventType: event.type }, 'Worker failed to enqueue stream event');
  });
});

logger.info('Background worker started (notifications + webhooks)');

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Worker shutting down');
  await stopEventConsumer();
  await Promise.all([notificationsWorker.close(), webhooksWorker.close()]);
  await closeQueues();
  await redis.quit().catch(() => redis.disconnect());
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
