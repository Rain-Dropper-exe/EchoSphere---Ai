// Health and readiness service containing the business logic for probe checks.
// Separating checks here keeps health.controller.ts thin (HTTP parsing/response only)
// and makes it easy to probe Postgres and Redis cleanly.

import type { HealthResponse, ReadyResponse, ServiceCheckStatus } from '@echosphere/shared';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';

export function getHealthStatus(): HealthResponse {
  return {
    status: 'ok',
    service: 'server',
    timestamp: new Date().toISOString(),
    // process.uptime() returns how many seconds this Node.js process has been running.
    uptimeSeconds: process.uptime(),
  };
}

async function checkPostgres(): Promise<ServiceCheckStatus> {
  try {
    // $queryRaw executes a parameterized raw SQL query. SELECT 1 is the cheapest
    // possible round-trip proving PostgreSQL is reachable and accepting queries.
    await prisma.$queryRaw`SELECT 1`;
    return 'ok';
  } catch (err) {
    logger.warn({ err }, 'PostgreSQL readiness check failed');
    return 'error';
  }
}

async function checkRedis(): Promise<ServiceCheckStatus> {
  try {
    // With lazyConnect: true, the very first check needs to initiate the connection.
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const result = await redis.ping();
    return result === 'PONG' ? 'ok' : 'error';
  } catch (err) {
    logger.warn({ err }, 'Redis readiness check failed');
    return 'error';
  }
}

export async function getReadinessStatus(): Promise<ReadyResponse> {
  // Promise.all runs both dependency probes in parallel to keep /ready fast.
  const [postgres, redisStatus] = await Promise.all([checkPostgres(), checkRedis()]);
  const allReady = postgres === 'ok' && redisStatus === 'ok';

  return {
    status: allReady ? 'ok' : 'not_ready',
    checks: {
      postgres,
      redis: redisStatus,
    },
    timestamp: new Date().toISOString(),
  };
}
