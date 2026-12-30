// Automated Vitest tests for V6 social & search rules:
// block rules preventing DMs/friend requests, DM access control,
// reaction uniqueness, GIF proxy gating (501 when unset), and search channel scoping.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Express } from 'express';
import request from 'supertest';
import type { AccessTokenPayload } from '../lib/tokens.js';

let signJwt: (p: AccessTokenPayload) => string;

interface FakeChannel {
  id: string;
  serverId: string | null;
  type: 'TEXT' | 'DM' | 'GROUP_DM';
  name: string;
  createdAt: Date;
}
interface FakeFriendship {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'PENDING' | 'ACCEPTED' | 'BLOCKED';
  createdAt: Date;
}

const users = new Map<string, { id: string; username: string; isBot: boolean }>();
const serverMembers: Array<{ serverId: string; userId: string; role: string }> = [];
const channels = new Map<string, FakeChannel>();
const channelMembers = new Set<string>(); // `${channelId}:${userId}`
const friendships: FakeFriendship[] = [];
const reactions = new Map<string, { id: string; messageId: string; userId: string; emoji: string }>();

const fakePrisma = {
  user: {
    findUnique: async ({ where }: { where: { id?: string; username?: string } }) => {
      if (where.id) return users.get(where.id) ?? null;
      return Array.from(users.values()).find((u) => u.username === where.username) ?? null;
    },
  },
  serverMember: {
    findMany: async ({ where }: { where: { userId: string; serverId?: string } }) =>
      serverMembers.filter(
        (m) => m.userId === where.userId && (!where.serverId || m.serverId === where.serverId),
      ),
    findUnique: async ({ where }: { where: { serverId_userId: { serverId: string; userId: string } } }) =>
      serverMembers.find(
        (m) =>
          m.serverId === where.serverId_userId.serverId &&
          m.userId === where.serverId_userId.userId,
      ) ?? null,
  },
  channel: {
    findUnique: async ({ where }: { where: { id: string } }) => channels.get(where.id) ?? null,
    findMany: async ({ where }: { where: { serverId: { in: string[] } } }) =>
      Array.from(channels.values()).filter(
        (c) => c.serverId !== null && where.serverId.in.includes(c.serverId),
      ),
    create: async ({ data }: { data: { id: string; serverId: string | null; name: string; type: 'DM' | 'GROUP_DM'; channelMembers: { create: Array<{ userId: string }> } } }) => {
      const ch: FakeChannel = {
        id: data.id,
        serverId: data.serverId,
        type: data.type,
        name: data.name,
        createdAt: new Date(),
      };
      channels.set(ch.id, ch);
      for (const cm of data.channelMembers.create) {
        channelMembers.add(`${ch.id}:${cm.userId}`);
      }
      return {
        ...ch,
        channelMembers: data.channelMembers.create.map((cm) => ({
          userId: cm.userId,
          user: users.get(cm.userId)!,
        })),
      };
    },
  },
  channelMember: {
    findUnique: async ({ where }: { where: { channelId_userId: { channelId: string; userId: string } } }) => {
      const key = `${where.channelId_userId.channelId}:${where.channelId_userId.userId}`;
      return channelMembers.has(key) ? { userId: where.channelId_userId.userId } : null;
    },
    findMany: async ({ where }: { where: { userId?: string; channelId?: string } }) => {
      const out: Array<{ userId: string; channelId: string }> = [];
      for (const entry of channelMembers) {
        const [cid, uid] = entry.split(':') as [string, string];
        if (where.userId && uid !== where.userId) continue;
        if (where.channelId && cid !== where.channelId) continue;
        out.push({ channelId: cid, userId: uid });
      }
      return out;
    },
  },
  friendship: {
    findFirst: async ({ where }: { where: { status?: string; OR: Array<{ requesterId: string; addresseeId: string }> } }) =>
      friendships.find(
        (f) =>
          (!where.status || f.status === where.status) &&
          where.OR.some((c) => c.requesterId === f.requesterId && c.addresseeId === f.addresseeId),
      ) ?? null,
    deleteMany: async ({ where }: { where: { OR: Array<{ requesterId: string; addresseeId: string }> } }) => {
      for (let i = friendships.length - 1; i >= 0; i--) {
        const f = friendships[i]!;
        if (where.OR.some((c) => c.requesterId === f.requesterId && c.addresseeId === f.addresseeId)) {
          friendships.splice(i, 1);
        }
      }
      return { count: 1 };
    },
    create: async ({ data }: { data: { id: string; requesterId: string; addresseeId: string; status: 'PENDING' | 'ACCEPTED' | 'BLOCKED' } }) => {
      const f: FakeFriendship = { ...data, createdAt: new Date() };
      friendships.push(f);
      return f;
    },
  },
  message: {
    findUnique: async () => ({ id: 'msg_1', channelId: 'dm_1', deletedAt: null }),
  },
  reaction: {
    upsert: async ({ where, create }: { where: { messageId_userId_emoji: { messageId: string; userId: string; emoji: string } }; create: { id: string; messageId: string; userId: string; emoji: string } }) => {
      const key = `${where.messageId_userId_emoji.messageId}:${where.messageId_userId_emoji.userId}:${where.messageId_userId_emoji.emoji}`;
      if (!reactions.has(key)) reactions.set(key, create);
      return reactions.get(key)!;
    },
  },
  $queryRaw: async () => [],
};

vi.mock('../lib/prisma.js', () => ({ prisma: fakePrisma }));
vi.mock('../lib/s3.js', () => ({
  buildObjectKey: () => 'attachments/test',
  createPresignedUploadUrl: async () => 'http://localhost:9000/upload',
  createPresignedDownloadUrl: async () => 'http://localhost:9000/download',
}));
vi.mock('../workers/queues.js', () => ({
  getNotificationsQueue: () => ({ getFailed: async () => [] }),
  getWebhooksQueue: () => ({ getFailed: async () => [] }),
}));
vi.mock('../lib/redis.js', () => ({
  redis: { ping: async () => 'PONG', on: () => undefined, xadd: async () => '1-0' },
}));

describe('V6 Social & Search rules', () => {
  let app: Express;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';

    const { signAccessToken } = await import('../lib/tokens.js');
    signJwt = signAccessToken;
    const { createApp } = await import('../app.js');
    app = createApp();
  });

  beforeEach(() => {
    users.clear();
    serverMembers.length = 0;
    channels.clear();
    channelMembers.clear();
    friendships.length = 0;
    reactions.clear();

    users.set('u_alice', { id: 'u_alice', username: 'alice', isBot: false });
    users.set('u_bob', { id: 'u_bob', username: 'bob', isBot: false });
    users.set('u_eve', { id: 'u_eve', username: 'eve', isBot: false });
  });

  it('prevents blocked users from opening DMs or sending friend requests', async () => {
    const aliceJwt = signJwt({ sub: 'u_alice', username: 'alice', email: 'a@example.com' });
    const bobJwt = signJwt({ sub: 'u_bob', username: 'bob', email: 'b@example.com' });

    const blockRes = await request(app)
      .post('/api/v1/friends/block')
      .set('Authorization', `Bearer ${aliceJwt}`)
      .send({ userId: 'u_bob' });
    expect(blockRes.status).toBe(204);

    const dmRes = await request(app)
      .post('/api/v1/dms')
      .set('Authorization', `Bearer ${bobJwt}`)
      .send({ recipientUserIds: ['u_alice'] });
    expect(dmRes.status).toBe(403);
    expect(dmRes.body.error.code).toBe('USER_BLOCKED');

    const frRes = await request(app)
      .post('/api/v1/friends/requests')
      .set('Authorization', `Bearer ${bobJwt}`)
      .send({ username: 'alice' });
    expect(frRes.status).toBe(403);
    expect(frRes.body.error.code).toBe('USER_BLOCKED');
  });

  it('enforces DM membership and reaction uniqueness', async () => {
    const aliceJwt = signJwt({ sub: 'u_alice', username: 'alice', email: 'a@example.com' });
    const eveJwt = signJwt({ sub: 'u_eve', username: 'eve', email: 'e@example.com' });

    channels.set('dm_1', {
      id: 'dm_1',
      serverId: null,
      type: 'DM',
      name: 'dm',
      createdAt: new Date(),
    });
    channelMembers.add('dm_1:u_alice');
    channelMembers.add('dm_1:u_bob');

    // Eve is not in dm_1 -> rejected
    const { assertCanAccessChannel } = await import('../modules/messages/messages.service.js');
    await expect(assertCanAccessChannel('dm_1', 'u_eve')).rejects.toMatchObject({
      statusCode: 403,
      code: 'NOT_A_MEMBER',
    });

    // Adding same emoji twice stores only one unique reaction row
    await request(app)
      .post('/api/v1/messages/msg_1/reactions')
      .set('Authorization', `Bearer ${aliceJwt}`)
      .send({ emoji: '🔥' });
    await request(app)
      .post('/api/v1/messages/msg_1/reactions')
      .set('Authorization', `Bearer ${aliceJwt}`)
      .send({ emoji: '🔥' });
    expect(reactions.size).toBe(1);

    // Non-member cannot react to dm_1 message
    const eveReact = await request(app)
      .post('/api/v1/messages/msg_1/reactions')
      .set('Authorization', `Bearer ${eveJwt}`)
      .send({ emoji: '👀' });
    expect(eveReact.status).toBe(403);
  });

  it('never leaks inaccessible channels in search scoping and gates GIF proxy on key', async () => {
    const { getAccessibleChannelIds } = await import('../modules/social/search.routes.js');
    serverMembers.push({ serverId: 'srv_public', userId: 'u_alice', role: 'MEMBER' });
    channels.set('ch_pub', { id: 'ch_pub', serverId: 'srv_public', type: 'TEXT', name: 'general', createdAt: new Date() });
    channels.set('ch_priv', { id: 'ch_priv', serverId: 'srv_secret', type: 'TEXT', name: 'admin', createdAt: new Date() });
    channelMembers.add('dm_bob:u_bob');

    const aliceChannels = await getAccessibleChannelIds('u_alice');
    expect(aliceChannels).toEqual(['ch_pub']);
    expect(await getAccessibleChannelIds('u_alice', undefined, 'ch_priv')).toEqual([]);

    const aliceJwt = signJwt({ sub: 'u_alice', username: 'alice', email: 'a@example.com' });
    const gifRes = await request(app)
      .get('/api/v1/gifs/search?q=cat')
      .set('Authorization', `Bearer ${aliceJwt}`);
    expect(gifRes.status).toBe(501);
    expect(gifRes.body.error.code).toBe('GIF_NOT_CONFIGURED');
  });

  it('rejects self friend requests and duplicate friend requests', async () => {
    const aliceJwt = signJwt({ sub: 'u_alice', username: 'alice', email: 'a@example.com' });

    const selfReq = await request(app)
      .post('/api/v1/friends/requests')
      .set('Authorization', `Bearer ${aliceJwt}`)
      .send({ username: 'alice' });
    expect(selfReq.status).toBe(400);
    expect(selfReq.body.error.code).toBe('INVALID_TARGET');

    const okReq = await request(app)
      .post('/api/v1/friends/requests')
      .set('Authorization', `Bearer ${aliceJwt}`)
      .send({ username: 'bob' });
    expect(okReq.status).toBe(201);

    const dupReq = await request(app)
      .post('/api/v1/friends/requests')
      .set('Authorization', `Bearer ${aliceJwt}`)
      .send({ username: 'bob' });
    expect(dupReq.status).toBe(400);
    expect(dupReq.body.error.code).toBe('FRIENDSHIP_EXISTS');
  });
});
