// Automated HTTP tests for the GET /health endpoint and 404 error contract.
// Uses Vitest (test runner + assertions) and supertest (in-memory HTTP requests
// against Express without needing to bind a port or start Postgres/Redis).

import { ErrorResponseSchema, HealthResponseSchema } from '@discord/shared';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Express } from 'express';

// Mock Prisma so unit tests never require a generated engine binary or live Postgres.
vi.mock('../lib/prisma.js', () => ({
  prisma: {
    $queryRaw: async () => [{ '?column?': 1 }],
  },
}));

describe('Health and error handling routes', () => {
  let app: Express;

  beforeAll(async () => {
    // Provide dummy URLs if tests run outside Docker without a .env file.
    // GET /health never connects to Postgres or Redis, so no containers are needed.
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';

    // Dynamic import ensures env.ts reads the test variables above when evaluated.
    const { createApp } = await import('../app.js');
    app = createApp();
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
