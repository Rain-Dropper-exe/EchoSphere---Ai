// BullMQ queue definitions shared by the API server (producer / dead-letter reader)
// and the standalone worker process (`server/src/worker.ts`).
// Both queues keep failed jobs (`removeOnFail: false`) so admins can inspect dead letters.

import type { DomainEvent } from '@echosphere/shared';
import { Queue } from 'bullmq';
import { env } from '../lib/env.js';

export const QUEUE_NAMES = {
  NOTIFICATIONS: 'notifications',
  WEBHOOKS: 'webhooks',
} as const;

export const DEFAULT_JOB_OPTIONS = {
  attempts: 5,
  backoff: {
    type: 'exponential' as const,
    delay: 1_000,
  },
  // Retain failed jobs so dead-letter inspection shows what broke after all retries.
  removeOnFail: false,
  removeOnComplete: 500,
};

export interface NotificationJobData {
  serverId: string;
  channelId: string;
  messageId: string;
  authorId: string;
  content: string;
}

export interface WebhookDeliveryJobData {
  webhookId: string;
  url: string;
  secret: string;
  event: DomainEvent;
}

export function getBullRedisConnection(): { url: string; maxRetriesPerRequest: null } {
  // BullMQ requires `maxRetriesPerRequest: null` on blocking worker connections.
  return {
    url: env.REDIS_URL,
    maxRetriesPerRequest: null,
  };
}

let notificationsQueue: Queue<NotificationJobData> | null = null;
let webhooksQueue: Queue<WebhookDeliveryJobData> | null = null;

export function getNotificationsQueue(): Queue<NotificationJobData> {
  if (!notificationsQueue) {
    notificationsQueue = new Queue<NotificationJobData>(QUEUE_NAMES.NOTIFICATIONS, {
      connection: getBullRedisConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
  }
  return notificationsQueue;
}

export function getWebhooksQueue(): Queue<WebhookDeliveryJobData> {
  if (!webhooksQueue) {
    webhooksQueue = new Queue<WebhookDeliveryJobData>(QUEUE_NAMES.WEBHOOKS, {
      connection: getBullRedisConnection(),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
  }
  return webhooksQueue;
}

export async function closeQueues(): Promise<void> {
  await Promise.all([notificationsQueue?.close(), webhooksQueue?.close()]);
  notificationsQueue = null;
  webhooksQueue = null;
}
