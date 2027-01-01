// Automated tests for V2 authentication flows:
// register, login, requireAuth, GET /api/v1/users/me, refresh rotation,
// reuse detection (revoking all sessions), logout, OAuth gating, and rate limiting.
// Uses lightweight in-memory fakes for Prisma and Redis so tests run fast with no containers.

import {
  AuthResponseSchema,
  ErrorResponseSchema,
  MeResponseSchema,
  OAuthProvidersSchema,
} from '@echosphere/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeUser {
  id: string;
  email: string;
  username: string;
  passwordHash: string | null;
  createdAt: Date;
}

const usersById = new Map<string, FakeUser>();
const redisStrings = new Map<string, string>();
const redisSets = new Map<string, Set<string>>();
const redisTtls = new Map<string, number>();

function resetStores(): void {
  usersById.clear();
  redisStrings.clear();
  redisSets.clear();
  redisTtls.clear();
}

function makeRedisPipeline() {
  const ops: Array<() => void> = [];
  const pipeline = {
    set(key: string, value: string, _mode?: string, ttl?: number) {
      ops.push(() => {
        redisStrings.set(key, value);
        if (typeof ttl === 'number') redisTtls.set(key, ttl);
      });
      return pipeline;
    },
    sadd(key: string, member: string) {
      ops.push(() => {
        const set = redisSets.get(key) ?? new Set<string>();
        set.add(member);
        redisSets.set(key, set);
      });
      return pipeline;
    },
    srem(key: string, member: string) {
      ops.push(() => {
        redisSets.get(key)?.delete(member);
      });
      return pipeline;
    },
    expire(key: string, ttl: number) {
      ops.push(() => {
        redisTtls.set(key, ttl);
      });
      return pipeline;
    },
    del(key: string) {
      ops.push(() => {
        redisStrings.delete(key);
        redisSets.delete(key);
        redisTtls.delete(key);
      });
      return pipeline;
    },
    async exec() {
      for (const op of ops) op();
      return [];
    },
  };
  return pipeline;
}

vi.mock('../lib/redis.js', () => ({
  redis: {
    get: async (key: string) => redisStrings.get(key) ?? null,
    set: async (key: string, value: string, _mode?: string, ttl?: number) => {
      redisStrings.set(key, value);
      if (typeof ttl === 'number') redisTtls.set(key, ttl);
      return 'OK';
    },
    del: async (key: string) => {
      const existed = redisStrings.delete(key) || redisSets.delete(key);
      redisTtls.delete(key);
      return existed ? 1 : 0;
    },
    smembers: async (key: string) => Array.from(redisSets.get(key) ?? []),
    incr: async (key: string) => {
      const next = Number(redisStrings.get(key) ?? '0') + 1;
      redisStrings.set(key, String(next));
      return next;
    },
    expire: async (key: string, ttl: number) => {
      redisTtls.set(key, ttl);
      return 1;
    },
    ttl: async (key: string) => redisTtls.get(key) ?? -1,
    pipeline: () => makeRedisPipeline(),
    ping: async () => 'PONG',
    on: () => undefined,
  },
}));

vi.mock('../lib/prisma.js', () => ({
  prisma: {
    user: {
      findFirst: async ({
        where,
      }: {
        where: { OR?: Array<{ email?: string; username?: string }> };
      }) => {
        for (const u of usersById.values()) {
          for (const cond of where.OR ?? []) {
            if (cond.email && u.email === cond.email) return u;
            if (cond.username && u.username === cond.username) return u;
          }
        }
        return null;
      },
      findUnique: async ({
        where,
      }: {
        where: { id?: string; email?: string; username?: string };
      }) => {
        if (where.id) return usersById.get(where.id) ?? null;
        for (const u of usersById.values()) {
          if (where.email && u.email === where.email) return u;
          if (where.username && u.username === where.username) return u;
        }
        return null;
      },
      create: async ({
        data,
      }: {
        data: { id: string; email: string; username: string; passwordHash: string | null };
      }) => {
        const user: FakeUser = {
          id: data.id,
          email: data.email,
          username: data.username,
          passwordHash: data.passwordHash,
          createdAt: new Date(),
        };
        usersById.set(user.id, user);
        return user;
      },
    },
    oAuthAccount: {
      findUnique: async () => null,
      create: async () => null,
    },
    $queryRaw: async () => [{ '?column?': 1 }],
  },
}));

function extractRefreshCookie(res: request.Response): string {
  const header = res.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  const refresh = cookies.find((c) => c.startsWith('refresh_token='));
  if (!refresh) {
    throw new Error('Expected refresh_token cookie in Set-Cookie header');
  }
  return refresh.split(';')[0]!;
}

describe('V2 Authentication API', () => {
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
    resetStores();
  });

  it('registers a user, hashes password, returns access token, and sets HttpOnly cookie', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'alice@example.com',
      username: 'alice',
      password: 'strong-password-123',
    });

    expect(res.status).toBe(201);
    const parsed = AuthResponseSchema.safeParse(res.body);
    expect(parsed.success).toBe(true);

    const setCookies = res.headers['set-cookie'];
    const cookieLine = Array.isArray(setCookies) ? setCookies[0] : setCookies;
    expect(cookieLine).toContain('refresh_token=');
    expect(cookieLine).toContain('HttpOnly');
    expect(cookieLine).toContain('SameSite=Lax');

    const storedUser = Array.from(usersById.values())[0]!;
    expect(storedUser.passwordHash).not.toBe('strong-password-123');
    expect(storedUser.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('rejects duplicate email or username with 409', async () => {
    await request(app).post('/api/v1/auth/register').send({
      email: 'bob@example.com',
      username: 'bob',
      password: 'strong-password-123',
    });

    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'bob@example.com',
      username: 'bob2',
      password: 'strong-password-123',
    });

    expect(dup.status).toBe(409);
    expect(ErrorResponseSchema.safeParse(dup.body).success).toBe(true);
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/v1/auth/register').send({
      email: 'carol@example.com',
      username: 'carol',
      password: 'correct-horse-battery',
    });

    const bad = await request(app).post('/api/v1/auth/login').send({
      email: 'carol@example.com',
      password: 'wrong-password',
    });
    expect(bad.status).toBe(401);

    const ok = await request(app).post('/api/v1/auth/login').send({
      email: 'carol@example.com',
      password: 'correct-horse-battery',
    });
    expect(ok.status).toBe(200);
    expect(AuthResponseSchema.safeParse(ok.body).success).toBe(true);
  });

  it('protects GET /api/v1/users/me with requireAuth', async () => {
    const unauth = await request(app).get('/api/v1/users/me');
    expect(unauth.status).toBe(401);

    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'dave@example.com',
      username: 'dave',
      password: 'strong-password-123',
    });

    const meRes = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${registerRes.body.accessToken}`);

    expect(meRes.status).toBe(200);
    const parsed = MeResponseSchema.safeParse(meRes.body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.user.email).toBe('dave@example.com');
      expect(parsed.data.user.username).toBe('dave');
    }
  });

  it('rotates refresh tokens on /refresh and rejects replayed tokens by revoking all sessions', async () => {
    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'eve@example.com',
      username: 'eve',
      password: 'strong-password-123',
    });
    const token1 = extractRefreshCookie(registerRes);

    // Second independent session (e.g. phone)
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'eve@example.com',
      password: 'strong-password-123',
    });
    const phoneToken = extractRefreshCookie(loginRes);

    // First refresh rotates token1 -> token2
    const refresh1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', [token1]);
    expect(refresh1.status).toBe(200);
    const token2 = extractRefreshCookie(refresh1);
    expect(token2).not.toBe(token1);

    // Replaying old token1 triggers reuse detection and revokes ALL sessions
    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', [token1]);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('REFRESH_TOKEN_REUSED');

    // Both token2 and phoneToken must now be rejected
    const afterRevoke2 = await request(app).post('/api/v1/auth/refresh').set('Cookie', [token2]);
    expect(afterRevoke2.status).toBe(401);

    const afterRevokePhone = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [phoneToken]);
    expect(afterRevokePhone.status).toBe(401);
  });

  it('logs out, clears cookie, and rejects replaying the logged-out refresh token', async () => {
    const registerRes = await request(app).post('/api/v1/auth/register').send({
      email: 'frank@example.com',
      username: 'frank',
      password: 'strong-password-123',
    });
    const cookie = extractRefreshCookie(registerRes);

    const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', [cookie]);
    expect(logoutRes.status).toBe(204);

    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', [cookie]);
    expect(replay.status).toBe(401);
  });

  it('rate limits repeated login requests by IP with 429', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'nobody@example.com',
        password: 'wrong',
      });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'wrong',
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });

  it('reports unconfigured OAuth providers cleanly when keys are absent', async () => {
    const providersRes = await request(app).get('/api/v1/auth/providers');
    expect(providersRes.status).toBe(200);
    const parsed = OAuthProvidersSchema.safeParse(providersRes.body);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.google).toBe(false);
      expect(parsed.data.github).toBe(false);
    }

    const googleRes = await request(app).get('/api/v1/auth/google');
    expect(googleRes.status).toBe(501);
    expect(googleRes.body.error.code).toBe('OAUTH_NOT_CONFIGURED');
  });

  it('rejects tampered/expired JWTs and invalid register payloads with consistent error shape', async () => {
    const tampered = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', 'Bearer not.a.real.jwt');
    expect(tampered.status).toBe(401);
    expect(ErrorResponseSchema.safeParse(tampered.body).success).toBe(true);

    const badReg = await request(app).post('/api/v1/auth/register').send({
      email: 'not-an-email',
      username: 'a',
      password: '123',
    });
    expect(badReg.status).toBe(400);
    expect(ErrorResponseSchema.safeParse(badReg.body).success).toBe(true);

    // Unknown email and wrong password return the exact same error message (no user enumeration)
    await request(app).post('/api/v1/auth/register').send({
      email: 'known@example.com',
      username: 'knownuser',
      password: 'strong-password-123',
    });
    const unknownLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'unknown@example.com',
      password: 'strong-password-123',
    });
    const wrongPwLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'known@example.com',
      password: 'wrong-password-123',
    });
    expect(unknownLogin.status).toBe(401);
    expect(wrongPwLogin.status).toBe(401);
    expect(unknownLogin.body.error.message).toBe(wrongPwLogin.body.error.message);
  });
});
