// Shared structured logger built with pino.
// pino writes fast JSON logs in production (easy for log aggregators to query) and
// pipes through pino-pretty in local development for readable, colorized output.

import { pino } from 'pino';
import { env } from './env.js';

const isDevelopment = env.NODE_ENV === 'development';

export const logger = pino({
  level: env.LOG_LEVEL,
  // Attach pino-pretty only in development so production stays fast JSON.
  transport: isDevelopment
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
});
