// Automated HTTP tests for V1 probe routes:
// GET /health (liveness), GET /ready (readiness: all ok, Postgres down, Redis down, both down -> 503),
// and the shared 404 error contract.

import { ErrorResponseSchema, HealthResponseSchema, ReadyResponseSchema } from '@echosphere/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const queryRawMock = vi.fn<() => Promise<unknown>>();
const pingMock = vi.fn<() => Promise<string>>();

vi.mock('../lib/prisma.js', () => ({
  prisma: {
    $queryRaw: () => queryRawMock(),
  },
}));

vi.mock('../lib/redis.js', () => ({
  redis: {
    status: 'ready',
    connect: async () => undefined,
    ping: () => pingMock(),
    on: () => undefined,
    duplicate: () => ({ xread: async () => null, on: () => undefined, quit: async () => 'OK' }),
  },
}));

describe('V1 Health, readiness, and error handling routes', () => {
  let app: Express;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';

    const { createApp } = await import('../app.js');
    app = createApp();
  });

  beforeEach(() => {
    queryRawMock.mockReset();
    pingMock.mockReset();
    queryRawMock.mockResolvedValue([{ '?column?': 1 }]);
    pingMock.mockResolvedValue('PONG');
  });

  it('GET /health returns 200 and matches HealthResponseSchema', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    const parsed = HealthResponseSchema.safeParse(res.body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.status).toBe('ok');
      expect(parsed.data.service).toBe('server');
    }
  });

  it('GET /ready returns 200 when both Postgres and Redis are ok', async () => {
    const res = await request(app).get('/ready');

    expect(res.status).toBe(200);
    const parsed = ReadyResponseSchema.parse(res.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.checks).toEqual({ postgres: 'ok', redis: 'ok' });
  });

  it('GET /ready returns 503 when Postgres is down', async () => {
    queryRawMock.mockRejectedValueOnce(new Error('DB connection refused'));
    const res = await request(app).get('/ready');

    expect(res.status).toBe(503);
    const parsed = ReadyResponseSchema.parse(res.body);
    expect(parsed.status).toBe('not_ready');
    expect(parsed.checks).toEqual({ postgres: 'error', redis: 'ok' });
  });

  it('GET /ready returns 503 when Redis is down', async () => {
    pingMock.mockRejectedValueOnce(new Error('Redis down'));
    const res = await request(app).get('/ready');

    expect(res.status).toBe(503);
    const parsed = ReadyResponseSchema.parse(res.body);
    expect(parsed.status).toBe('not_ready');
    expect(parsed.checks).toEqual({ postgres: 'ok', redis: 'error' });
  });

  it('GET /ready returns 503 when both Postgres and Redis are down', async () => {
    queryRawMock.mockRejectedValueOnce(new Error('DB down'));
    pingMock.mockRejectedValueOnce(new Error('Redis down'));
    const res = await request(app).get('/ready');

    expect(res.status).toBe(503);
    const parsed = ReadyResponseSchema.parse(res.body);
    expect(parsed.status).toBe('not_ready');
    expect(parsed.checks).toEqual({ postgres: 'error', redis: 'error' });
  });

  it('returns 404 with the shared error shape for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist');

    expect(res.status).toBe(404);
    const parsed = ErrorResponseSchema.safeParse(res.body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.error.code).toBe('NOT_FOUND');
    }
  });
});
