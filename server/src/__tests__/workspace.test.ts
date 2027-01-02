// Automated Vitest suite for V3 workspace routes:
// permission matrix (OWNER/ADMIN/MEMBER/non-member), cursor pagination boundaries,
// soft delete visibility, and bot token auth + scope enforcement.

import {
  CreateBotResponseSchema,
  CreateServerResponseSchema,
  ListMessagesResponseSchema,
  type ServerRole,
} from '@echosphere/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccessTokenPayload } from '../lib/tokens.js';

let signAccessTokenFn: (payload: AccessTokenPayload) => string;

interface FakeUser {
  id: string;
  email: string;
  username: string;
  passwordHash: string | null;
  isBot: boolean;
  createdAt: Date;
}
interface FakeServer {
  id: string;
  name: string;
  iconUrl: string | null;
  ownerId: string;
  createdAt: Date;
}
interface FakeMember {
  serverId: string;
  userId: string;
  role: ServerRole;
  joinedAt: Date;
}
interface FakeChannel {
  id: string;
  serverId: string;
  name: string;
  type: 'TEXT';
  position: number;
  createdAt: Date;
}
interface FakeMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  replyToId: string | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}
interface FakeInvite {
  id: string;
  code: string;
  serverId: string;
  createdById: string;
  expiresAt: Date | null;
  maxUses: number | null;
  uses: number;
  createdAt: Date;
}
interface FakeBotToken {
  id: string;
  userId: string;
  serverId: string;
  tokenHash: string;
  scopes: string[];
  revokedAt: Date | null;
  createdAt: Date;
}

const users = new Map<string, FakeUser>();
const servers = new Map<string, FakeServer>();
const members = new Map<string, FakeMember>();
const channels = new Map<string, FakeChannel>();
const messages = new Map<string, FakeMessage>();
const invites = new Map<string, FakeInvite>();
const botTokens = new Map<string, FakeBotToken>();
const roles = new Map<string, { id: string; serverId: string; name: string; position: number; permissions: string; isEveryone: boolean }>();
const memberRoles = new Map<string, { serverId: string; userId: string; roleId: string }>();

const memberKey = (serverId: string, userId: string) => `${serverId}:${userId}`;

function resetDb(): void {
  users.clear();
  servers.clear();
  members.clear();
  channels.clear();
  messages.clear();
  invites.clear();
  botTokens.clear();
  roles.clear();
  memberRoles.clear();
}

function seedUser(id: string, username: string): string {
  users.set(id, {
    id,
    email: `${username}@example.com`,
    username,
    passwordHash: null,
    isBot: false,
    createdAt: new Date(),
  });
  return signAccessTokenFn({ sub: id, username, email: `${username}@example.com` });
}

const fakePrisma = {
  $transaction: async <T>(arg: ((tx: typeof fakePrisma) => Promise<T>) | Promise<T>[]) => {
    if (typeof arg === 'function') return arg(fakePrisma);
    return Promise.all(arg);
  },
  user: {
    create: async ({ data }: { data: { id: string; email: string; username: string; passwordHash: string | null; isBot?: boolean } }) => {
      const u: FakeUser = {
        id: data.id,
        email: data.email,
        username: data.username,
        passwordHash: data.passwordHash,
        isBot: data.isBot ?? false,
        createdAt: new Date(),
      };
      users.set(u.id, u);
      return u;
    },
    findUnique: async ({ where }: { where: { id?: string; email?: string; username?: string } }) => {
      if (where.id) return users.get(where.id) ?? null;
      return null;
    },
  },
  server: {
    create: async ({ data }: { data: { id: string; name: string; ownerId: string } }) => {
      const s: FakeServer = {
        id: data.id,
        name: data.name,
        iconUrl: null,
        ownerId: data.ownerId,
        createdAt: new Date(),
      };
      servers.set(s.id, s);
      return s;
    },
    findUnique: async ({ where }: { where: { id: string } }) => {
      const s = servers.get(where.id);
      if (!s) return null;
      return {
        ...s,
        channels: Array.from(channels.values())
          .filter((c) => c.serverId === s.id)
          .sort((a, b) => a.position - b.position),
        _count: {
          members: Array.from(members.values()).filter((m) => m.serverId === s.id).length,
        },
      };
    },
    delete: async ({ where }: { where: { id: string } }) => {
      servers.delete(where.id);
    },
  },
  serverMember: {
    create: async ({ data }: { data: { serverId: string; userId: string; role: ServerRole } }) => {
      const m: FakeMember = { ...data, joinedAt: new Date() };
      members.set(memberKey(data.serverId, data.userId), m);
      return m;
    },
    findUnique: async ({ where }: { where: { serverId_userId: { serverId: string; userId: string } } }) => {
      const m = members.get(memberKey(where.serverId_userId.serverId, where.serverId_userId.userId));
      if (!m) return null;
      const u = users.get(m.userId)!;
      return { ...m, user: { username: u.username, isBot: u.isBot } };
    },
    findMany: async ({ where }: { where: { userId?: string; serverId?: string } }) => {
      return Array.from(members.values())
        .filter((m) => (where.userId ? m.userId === where.userId : true))
        .filter((m) => (where.serverId ? m.serverId === where.serverId : true))
        .map((m) => ({
          ...m,
          server: servers.get(m.serverId)!,
          user: users.get(m.userId)!,
        }));
    },
    update: async ({ where, data }: { where: { serverId_userId: { serverId: string; userId: string } }; data: { role: ServerRole } }) => {
      const key = memberKey(where.serverId_userId.serverId, where.serverId_userId.userId);
      const m = members.get(key)!;
      m.role = data.role;
      const u = users.get(m.userId)!;
      return { ...m, user: { username: u.username, isBot: u.isBot } };
    },
    delete: async ({ where }: { where: { serverId_userId: { serverId: string; userId: string } } }) => {
      members.delete(memberKey(where.serverId_userId.serverId, where.serverId_userId.userId));
    },
  },
  channel: {
    create: async ({ data }: { data: { id: string; serverId: string; name: string; type: 'TEXT'; position: number } }) => {
      const c: FakeChannel = { ...data, createdAt: new Date() };
      channels.set(c.id, c);
      return c;
    },
    findFirst: async ({ where }: { where: { serverId: string } }) => {
      return (
        Array.from(channels.values())
          .filter((c) => c.serverId === where.serverId)
          .sort((a, b) => b.position - a.position)[0] ?? null
      );
    },
    findUnique: async ({ where }: { where: { id: string } }) => channels.get(where.id) ?? null,
    findMany: async ({ where }: { where: { serverId: string } }) =>
      Array.from(channels.values())
        .filter((c) => c.serverId === where.serverId)
        .sort((a, b) => a.position - b.position),
    update: async ({ where, data }: { where: { id: string }; data: { name: string } }) => {
      const c = channels.get(where.id)!;
      c.name = data.name;
      return c;
    },
    updateMany: async ({ where, data }: { where: { id: string; serverId: string }; data: { position: number } }) => {
      const c = channels.get(where.id);
      if (c && c.serverId === where.serverId) c.position = data.position;
      return { count: c ? 1 : 0 };
    },
    delete: async ({ where }: { where: { id: string } }) => {
      channels.delete(where.id);
    },
  },
  message: {
    create: async ({ data }: { data: { id: string; channelId: string; authorId: string; content: string; replyToId: string | null } }) => {
      const msg: FakeMessage = {
        ...data,
        editedAt: null,
        deletedAt: null,
        createdAt: new Date(),
      };
      messages.set(msg.id, msg);
      const u = users.get(msg.authorId)!;
      return { ...msg, author: { id: u.id, username: u.username, isBot: u.isBot } };
    },
    findUnique: async ({ where }: { where: { id: string } }) => {
      const msg = messages.get(where.id);
      if (!msg) return null;
      const ch = channels.get(msg.channelId)!;
      return { ...msg, channel: { serverId: ch.serverId } };
    },
    findMany: async ({
      where,
      take,
    }: {
      where: { channelId: string; deletedAt: null; id?: { lt: string } };
      take: number;
    }) => {
      return Array.from(messages.values())
        .filter((m) => m.channelId === where.channelId && m.deletedAt === null)
        .filter((m) => (where.id?.lt ? m.id < where.id.lt : true))
        .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
        .slice(0, take)
        .map((m) => {
          const u = users.get(m.authorId)!;
          return { ...m, author: { id: u.id, username: u.username, isBot: u.isBot } };
        });
    },
    update: async ({ where, data }: { where: { id: string }; data: { content?: string; editedAt?: Date; deletedAt?: Date } }) => {
      const msg = messages.get(where.id)!;
      if (data.content !== undefined) msg.content = data.content;
      if (data.editedAt !== undefined) msg.editedAt = data.editedAt;
      if (data.deletedAt !== undefined) msg.deletedAt = data.deletedAt;
      const u = users.get(msg.authorId)!;
      return { ...msg, author: { id: u.id, username: u.username, isBot: u.isBot } };
    },
  },
  invite: {
    create: async ({ data }: { data: { id: string; code: string; serverId: string; createdById: string; expiresAt: Date | null; maxUses: number | null } }) => {
      const inv: FakeInvite = { ...data, uses: 0, createdAt: new Date() };
      invites.set(inv.id, inv);
      return inv;
    },
    findMany: async ({ where }: { where: { serverId: string } }) =>
      Array.from(invites.values()).filter((i) => i.serverId === where.serverId),
    findUnique: async ({ where }: { where: { code: string } }) => {
      const inv = Array.from(invites.values()).find((i) => i.code === where.code);
      if (!inv) return null;
      return { ...inv, server: servers.get(inv.serverId)! };
    },
    update: async ({ where, data }: { where: { id: string }; data: { uses: { increment: number } } }) => {
      const inv = invites.get(where.id)!;
      inv.uses += data.uses.increment;
      return inv;
    },
    deleteMany: async ({ where }: { where: { id: string; serverId: string } }) => {
      const inv = invites.get(where.id);
      if (inv && inv.serverId === where.serverId) {
        invites.delete(where.id);
        return { count: 1 };
      }
      return { count: 0 };
    },
  },
  botToken: {
    create: async ({ data }: { data: { id: string; userId: string; serverId: string; tokenHash: string; scopes: string[] } }) => {
      const bt: FakeBotToken = { ...data, revokedAt: null, createdAt: new Date() };
      botTokens.set(bt.id, bt);
      return bt;
    },
    findUnique: async ({ where }: { where: { tokenHash: string } }) => {
      const bt = Array.from(botTokens.values()).find((t) => t.tokenHash === where.tokenHash);
      if (!bt) return null;
      const u = users.get(bt.userId)!;
      return { ...bt, user: { id: u.id, username: u.username, email: u.email, isBot: u.isBot } };
    },
    findMany: async ({ where }: { where: { serverId: string } }) =>
      Array.from(botTokens.values())
        .filter((t) => t.serverId === where.serverId)
        .map((t) => ({ ...t, user: { username: users.get(t.userId)!.username } })),
    updateMany: async ({ where, data }: { where: { id: string; serverId: string; revokedAt: null }; data: { revokedAt: Date } }) => {
      const bt = botTokens.get(where.id);
      if (bt && bt.serverId === where.serverId && bt.revokedAt === null) {
        bt.revokedAt = data.revokedAt;
        return { count: 1 };
      }
      return { count: 0 };
    },
  },
  oAuthAccount: { findUnique: async () => null, create: async () => null },
  role: {
    create: async ({ data }: { data: { id: string; serverId: string; name: string; position: number; permissions: string; isEveryone: boolean } }) => {
      const r = { ...data, createdAt: new Date() };
      roles.set(r.id, r);
      return r;
    },
    findFirst: async ({ where }: { where: { serverId: string; name?: string; isEveryone?: boolean } }) => {
      for (const r of roles.values()) {
        if (r.serverId !== where.serverId) continue;
        if (where.name !== undefined && r.name !== where.name) continue;
        if (where.isEveryone !== undefined && r.isEveryone !== where.isEveryone) continue;
        return r;
      }
      return null;
    },
    findMany: async ({ where }: { where: { serverId: string } }) =>
      Array.from(roles.values()).filter((r) => r.serverId === where.serverId),
  },
  memberRole: {
    findMany: async ({ where }: { where: { serverId: string; userId: string } }) =>
      Array.from(memberRoles.values())
        .filter((mr) => mr.serverId === where.serverId && mr.userId === where.userId)
        .map((mr) => ({ ...mr, role: roles.get(mr.roleId)! })),
    upsert: async ({ create }: { create: { serverId: string; userId: string; roleId: string } }) => {
      memberRoles.set(`${create.serverId}:${create.userId}:${create.roleId}`, create);
      return create;
    },
    deleteMany: async ({ where }: { where: { serverId: string; userId: string; roleId: string } }) => {
      memberRoles.delete(`${where.serverId}:${where.userId}:${where.roleId}`);
      return { count: 1 };
    },
  },
  roomOverwrite: {
    findMany: async () => [],
  },
  $queryRaw: async () => [{ '?column?': 1 }],
};

vi.mock('../lib/prisma.js', () => ({ prisma: fakePrisma }));
vi.mock('../lib/redis.js', () => ({
  redis: {
    ping: async () => 'PONG',
    on: () => undefined,
    xadd: async () => '1-0',
    duplicate: () => ({ xread: async () => null, on: () => undefined, quit: async () => 'OK' }),
  },
}));

describe('V3 Workspace API (RBAC, pagination, soft delete, bots)', () => {
  let app: Express;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';

    const { signAccessToken } = await import('../lib/tokens.js');
    signAccessTokenFn = signAccessToken;
    const { createApp } = await import('../app.js');
    app = createApp();
  });

  beforeEach(() => resetDb());

  it('enforces the RBAC permission matrix across OWNER, ADMIN, MEMBER, and non-members', async () => {
    const ownerJwt = seedUser('u_owner', 'owner');
    const memberJwt = seedUser('u_member', 'member');
    const outsiderJwt = seedUser('u_out', 'outsider');

    const createRes = await request(app)
      .post('/api/v1/servers')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ name: 'Dev Guild' });
    expect(createRes.status).toBe(201);
    const server = CreateServerResponseSchema.parse(createRes.body).server;

    // Outsider cannot view server
    const outRes = await request(app)
      .get(`/api/v1/servers/${server.id}`)
      .set('Authorization', `Bearer ${outsiderJwt}`);
    expect(outRes.status).toBe(403);

    // Owner creates invite; member joins
    const invRes = await request(app)
      .post(`/api/v1/servers/${server.id}/invites`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ maxUses: 5 });
    expect(invRes.status).toBe(201);

    const joinRes = await request(app)
      .post(`/api/v1/invites/${invRes.body.invite.code}/join`)
      .set('Authorization', `Bearer ${memberJwt}`);
    expect(joinRes.status).toBe(200);

    // MEMBER cannot create or delete channels
    const memberCreateCh = await request(app)
      .post(`/api/v1/servers/${server.id}/channels`)
      .set('Authorization', `Bearer ${memberJwt}`)
      .send({ name: 'secret' });
    expect(memberCreateCh.status).toBe(403);

    // Promote member -> ADMIN; now they can create channels but still cannot delete the server
    const promote = await request(app)
      .patch(`/api/v1/servers/${server.id}/members/u_member/role`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ role: 'ADMIN' });
    expect(promote.status).toBe(200);

    const adminCreateCh = await request(app)
      .post(`/api/v1/servers/${server.id}/channels`)
      .set('Authorization', `Bearer ${memberJwt}`)
      .send({ name: 'announcements' });
    expect(adminCreateCh.status).toBe(201);

    const adminDeleteServer = await request(app)
      .delete(`/api/v1/servers/${server.id}`)
      .set('Authorization', `Bearer ${memberJwt}`);
    expect(adminDeleteServer.status).toBe(403);

    // OWNER can delete server
    const ownerDeleteServer = await request(app)
      .delete(`/api/v1/servers/${server.id}`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(ownerDeleteServer.status).toBe(204);
  });

  it('paginates messages newest-first with cursor boundaries and hides soft-deleted messages', async () => {
    const ownerJwt = seedUser('u_owner', 'owner');
    const createRes = await request(app)
      .post('/api/v1/servers')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ name: 'Chat' });
    const server = CreateServerResponseSchema.parse(createRes.body).server;
    const channelId = server.channels[0]!.id;

    // Seed 5 messages with ordered IDs
    const sentIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const mRes = await request(app)
        .post(`/api/v1/channels/${channelId}/messages`)
        .set('Authorization', `Bearer ${ownerJwt}`)
        .send({ content: `msg-${i}` });
      expect(mRes.status).toBe(201);
      sentIds.push(mRes.body.message.id);
    }

    // First page: limit=2 -> returns msg-5, msg-4 with nextCursor=msg-4.id
    const page1 = await request(app)
      .get(`/api/v1/channels/${channelId}/messages?limit=2`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(page1.status).toBe(200);
    const p1 = ListMessagesResponseSchema.parse(page1.body);
    expect(p1.messages.map((m) => m.content)).toEqual(['msg-5', 'msg-4']);
    expect(p1.nextCursor).toBe(p1.messages[1]!.id);

    // Soft-delete msg-3
    const delRes = await request(app)
      .delete(`/api/v1/messages/${sentIds[2]}`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(delRes.status).toBe(204);

    // Editing a soft-deleted message returns 404
    const editDeleted = await request(app)
      .patch(`/api/v1/messages/${sentIds[2]}`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ content: 'nope' });
    expect(editDeleted.status).toBe(404);

    // Second page using before=<nextCursor> skips deleted msg-3 -> returns msg-2, msg-1
    const page2 = await request(app)
      .get(`/api/v1/channels/${channelId}/messages?before=${p1.nextCursor}&limit=2`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    const p2 = ListMessagesResponseSchema.parse(page2.body);
    expect(p2.messages.map((m) => m.content)).toEqual(['msg-2', 'msg-1']);
    expect(p2.messages[0]!.author.username).toBe('owner');
  });

  it('authenticates bot tokens, enforces scopes, and rejects revoked tokens', async () => {
    const ownerJwt = seedUser('u_owner', 'owner');
    const createRes = await request(app)
      .post('/api/v1/servers')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ name: 'Bot Hub' });
    const server = CreateServerResponseSchema.parse(createRes.body).server;
    const channelId = server.channels[0]!.id;

    // Create a send-only bot
    const botRes = await request(app)
      .post(`/api/v1/servers/${server.id}/bots`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ username: 'notifier', scopes: ['send:messages'] });
    expect(botRes.status).toBe(201);
    const { bot, token } = CreateBotResponseSchema.parse(botRes.body);

    // Bot can send messages
    const sendOk = await request(app)
      .post(`/api/v1/channels/${channelId}/messages`)
      .set('Authorization', `Bot ${token}`)
      .send({ content: 'Hello from bot!' });
    expect(sendOk.status).toBe(201);
    expect(sendOk.body.message.author.isBot).toBe(true);

    // Bot cannot read messages (missing read:messages scope)
    const readDenied = await request(app)
      .get(`/api/v1/channels/${channelId}/messages`)
      .set('Authorization', `Bot ${token}`);
    expect(readDenied.status).toBe(403);
    expect(readDenied.body.error.code).toBe('INSUFFICIENT_SCOPE');

    // Revoking bot invalidates its token immediately
    const revokeRes = await request(app)
      .delete(`/api/v1/servers/${server.id}/bots/${bot.id}`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(revokeRes.status).toBe(204);

    const afterRevoke = await request(app)
      .post(`/api/v1/channels/${channelId}/messages`)
      .set('Authorization', `Bot ${token}`)
      .send({ content: 'should fail' });
    expect(afterRevoke.status).toBe(401);
  });

  it('enforces invite limits/expiry, owner leave guard, and admin kick hierarchy', async () => {
    const ownerJwt = seedUser('u_owner', 'owner');
    const adminJwt = seedUser('u_admin', 'admin');
    const memberJwt = seedUser('u_member', 'member');

    const createRes = await request(app)
      .post('/api/v1/servers')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ name: 'Edge Guild' });
    const server = CreateServerResponseSchema.parse(createRes.body).server;

    // Owner cannot leave own server
    const ownerLeave = await request(app)
      .post(`/api/v1/servers/${server.id}/leave`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(ownerLeave.status).toBe(400);
    expect(ownerLeave.body.error.code).toBe('OWNER_CANNOT_LEAVE');

    // Invite with maxUses: 1
    const invRes = await request(app)
      .post(`/api/v1/servers/${server.id}/invites`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ maxUses: 1 });
    const code = invRes.body.invite.code as string;

    // First join succeeds
    expect(
      (
        await request(app)
          .post(`/api/v1/invites/${code}/join`)
          .set('Authorization', `Bearer ${adminJwt}`)
      ).status,
    ).toBe(200);

    // Second different user rejected (exhausted)
    const exhausted = await request(app)
      .post(`/api/v1/invites/${code}/join`)
      .set('Authorization', `Bearer ${memberJwt}`);
    expect(exhausted.status).toBe(400);
    expect(exhausted.body.error.code).toBe('INVITE_EXHAUSTED');

    // Promote admin, join member with fresh invite
    await request(app)
      .patch(`/api/v1/servers/${server.id}/members/u_admin/role`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ role: 'ADMIN' });
    const inv2 = await request(app)
      .post(`/api/v1/servers/${server.id}/invites`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({});
    await request(app)
      .post(`/api/v1/invites/${inv2.body.invite.code}/join`)
      .set('Authorization', `Bearer ${memberJwt}`);

    // Admin cannot kick owner
    const kickOwner = await request(app)
      .delete(`/api/v1/servers/${server.id}/members/u_owner`)
      .set('Authorization', `Bearer ${adminJwt}`);
    expect(kickOwner.status).toBe(403);

    // Member cannot edit another user's message
    const ownerMsg = await request(app)
      .post(`/api/v1/channels/${server.channels[0]!.id}/messages`)
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({ content: 'owner text' });
    const memberEdit = await request(app)
      .patch(`/api/v1/messages/${ownerMsg.body.message.id}`)
      .set('Authorization', `Bearer ${memberJwt}`)
      .send({ content: 'hijacked' });
    expect(memberEdit.status).toBe(403);

    // Empty page on non-matching cursor returns [] and nextCursor: null
    const emptyPage = await request(app)
      .get(`/api/v1/channels/${server.channels[0]!.id}/messages?before=00000000000000000000000000&limit=1`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(emptyPage.status).toBe(200);
    expect(emptyPage.body.messages).toEqual([]);
    expect(emptyPage.body.nextCursor).toBeNull();
  });
});
