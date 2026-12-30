// Singleton ioredis client for Redis access.
// ioredis is chosen over node-redis because it is the standard client for BullMQ
// queues and the Socket.IO Redis adapter we will add in later versions.

import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

// Fail fast in readiness checks instead of hanging when Redis is down.
const REDIS_CONNECT_TIMEOUT_MS = 2000;
const REDIS_MAX_RETRIES_PER_REQUEST = 1;

export const redis = new Redis(env.REDIS_URL, {
  // lazyConnect defers opening the TCP socket until the first Redis command is sent,
  // so importing this module (for example in GET /health tests) does not connect.
  lazyConnect: true,
  // Fail commands right away when disconnected instead of buffering them indefinitely.
  enableOfflineQueue: false,
  connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
  maxRetriesPerRequest: REDIS_MAX_RETRIES_PER_REQUEST,
});

// Always attach an 'error' listener to EventEmitters in Node.js; otherwise an
// unhandled Redis connection error would crash the entire process.
redis.on('error', (err: Error) => {
  logger.warn({ err }, 'Redis client error');
});

redis.on('ready', () => {
  logger.info('Redis connection ready');
});
