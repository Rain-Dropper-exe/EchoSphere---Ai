// Simple fixed-window IP rate limiter backed by Redis INCR + EXPIRE.
// Protects login and register endpoints from brute-force password guessing
// and automated account spam using a shared counter across server instances.

import type { NextFunction, Request, Response } from 'express';
import { redis } from '../lib/redis.js';
import { redisKeys } from '../lib/redisKeys.js';
import { AppError } from './errorHandler.js';

const HTTP_TOO_MANY_REQUESTS = 429;

export interface RateLimitOptions {
  action: string;
  windowSeconds: number;
  maxRequests: number;
}

export function createAuthRateLimiter(options: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const key = redisKeys.rateLimitAuth(options.action, ip);

    try {
      // INCR atomically initializes missing keys to 1 or increments an existing counter.
      const count = await redis.incr(key);
      if (count === 1) {
        // Set the expiration only when the window begins so the counter resets cleanly.
        await redis.expire(key, options.windowSeconds);
      }

      if (count > options.maxRequests) {
        const ttl = await redis.ttl(key);
        if (ttl > 0) {
          res.setHeader('Retry-After', String(ttl));
        }
        next(
          new AppError(
            HTTP_TOO_MANY_REQUESTS,
            'RATE_LIMITED',
            'Too many requests. Please try again later.',
          ),
        );
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
