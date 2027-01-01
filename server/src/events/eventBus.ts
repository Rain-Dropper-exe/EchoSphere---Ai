// Redis Stream domain event bus ("events" stream).
// Services call `publishEvent()` after committing mutations to PostgreSQL.
// Decoupling writers from consumers lets Socket.IO, webhooks (V5), and AI agents (V18+)
// react independently to the same stream without core modules importing them.

import { DomainEventSchema, type DomainEvent } from '@echosphere/shared';
import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';
import { redisKeys } from '../lib/redisKeys.js';

// Approximate max stream length keeps local Redis memory bounded while preserving history.
const EVENTS_STREAM_MAX_LEN = 10_000;
const STREAM_BLOCK_MS = 2_000;

export interface EventBusClient {
  xadd: (key: string, ...args: Array<string | number>) => Promise<string | null>;
}

// Appends a validated domain event to the Redis Stream `events`.
export async function publishEvent(
  event: DomainEvent,
  client: EventBusClient = redis,
): Promise<string | null> {
  const validated = DomainEventSchema.parse(event);
  return client.xadd(
    redisKeys.eventsStream,
    'MAXLEN',
    '~',
    EVENTS_STREAM_MAX_LEN,
    '*',
    'type',
    validated.type,
    'payload',
    JSON.stringify(validated),
  );
}

// Parses a raw Redis XREAD field-value array (['type', '...', 'payload', '...']) into a DomainEvent.
export function parseEventRecord(fields: string[]): DomainEvent | null {
  for (let i = 0; i < fields.length; i += 2) {
    if (fields[i] === 'payload') {
      const raw = fields[i + 1];
      if (!raw) return null;
      const parsed = DomainEventSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        logger.warn({ issues: parsed.error.issues }, 'Dropped invalid domain event from stream');
        return null;
      }
      return parsed.data;
    }
  }
  return null;
}

// Helper for fire-and-forget publishing after a Postgres write commits.
// A transient Redis hiccup should be logged, not roll back an already-saved message.
export function emitDomainEventSafely(event: DomainEvent): void {
  publishEvent(event).catch((err: unknown) => {
    logger.warn({ err, eventType: event.type }, 'Failed to publish domain event');
  });
}

let consumerRunning = false;
let consumerReader: ReturnType<typeof redis.duplicate> | null = null;

// Starts a per-instance fanout consumer tailing the Redis Stream from `$` (new events only).
// Every server instance receives every new event and broadcasts it to its own Socket.IO rooms.
export function startEventConsumer(onEvent: (event: DomainEvent) => void): void {
  if (consumerRunning) return;
  consumerRunning = true;

  // Blocking XREAD holds a connection open, so it MUST use a dedicated duplicated Redis client.
  // Override lazyConnect/enableOfflineQueue so XREAD connects cleanly instead of throwing on startup.
  const reader = redis.duplicate({ lazyConnect: false, enableOfflineQueue: true });
  consumerReader = reader;
  reader.on('error', (err: Error) => {
    logger.warn({ err }, 'Event bus Redis reader error');
  });

  let lastId = '$';

  const loop = async (): Promise<void> => {
    while (consumerRunning) {
      try {
        const result = (await reader.xread(
          'BLOCK',
          STREAM_BLOCK_MS,
          'STREAMS',
          redisKeys.eventsStream,
          lastId,
        )) as Array<[string, Array<[string, string[]]>]> | null;

        if (!result) continue;

        for (const [, entries] of result) {
          for (const [id, fields] of entries) {
            lastId = id;
            const event = parseEventRecord(fields);
            if (event) {
              onEvent(event);
            }
          }
        }
      } catch (err) {
        if (!consumerRunning) break;
        logger.warn({ err }, 'Event bus consumer loop error â€” retrying');
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  };

  void loop();
  logger.info({ stream: redisKeys.eventsStream }, 'Redis Stream event consumer started');
}

export async function stopEventConsumer(): Promise<void> {
  consumerRunning = false;
  if (consumerReader) {
    const reader = consumerReader;
    consumerReader = null;
    try {
      await reader.quit();
    } catch {
      reader.disconnect();
    }
  }
}
