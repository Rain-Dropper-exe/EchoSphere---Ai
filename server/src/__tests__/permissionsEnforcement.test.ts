// Integration tests verifying F2: computePermissions enforcement across routes & services
// with custom roles, role hierarchy (canManageRole), and room overwrites (allowed and denied).

import { DEFAULT_EVERYONE_PERMISSIONS, PERMISSIONS } from '@echosphere/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccessTokenPayload } from '../lib/tokens.js';

let signAccessTokenFn: (payload: AccessTokenPayload) => string;

interface FakeRole {
  id: string;
  serverId: string;
  name: string;
  color: string | null;
  position: number;
  permissions: string;
  hoist: boolean;
  isEveryone: boolean;
  createdAt: Date;
}
interface FakeMemberRole {
  serverId: string;
  userId: string;
  roleId: string;
}
interface FakeOverwrite {
  id: string;
  channelId: string;
  targetType: string;
  targetId: string;
  allow: string;
  deny: string;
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
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  nickname: string | null;
  timeoutUntil: Date | null;
  joinedAt: Date;
}
interface FakeChannel {
  id: string;
  serverId: string;
  name: string;
  type: 'TEXT' | 'VOICE';
  position: number;
  createdAt: Date;
}
interface FakeMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  replyToId: string | null;
  pinnedAt: Date | null;
  pinnedById: string | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
}

const servers = new Map<string, FakeServer>();
const members = new Map<string, FakeMember>();
const roles = new Map<string, FakeRole>();
const memberRoles = new Map<string, FakeMemberRole>();
const overwrites = new Map<string, FakeOverwrite>();
const channels = new Map<string, FakeChannel>();
const messages = new Map<string, FakeMessage>();
const auditLogs: Array<{ id: string; serverId: string; actorId: string; action: string }> = [];

const mKey = (s: string, u: string) => `${s}:${u}`;
const mrKey = (s: string, u: string, r: string) => `${s}:${u}:${r}`;
const owKey = (c: string, t: string, id: string) => `${c}:${t}:${id}`;

function resetDb(): void {
  servers.clear();
  members.clear();
  roles.clear();
  memberRoles.clear();
  overwrites.clear();
  channels.clear();
  messages.clear();
  auditLogs.length = 0;

  servers.set('srv_1', {
    id: 'srv_1',
    name: 'Perm Space',
    iconUrl: null,
    ownerId: 'u_owner',
    createdAt: new Date(),
  });
  members.set(mKey('srv_1', 'u_owner'), {
    serverId: 'srv_1',
    userId: 'u_owner',
    role: 'OWNER',
    nickname: null,
    timeoutUntil: null,
    joinedAt: new Date(),
  });
  members.set(mKey('srv_1', 'u_mod'), {
    serverId: 'srv_1',
    userId: 'u_mod',
    role: 'MEMBER',
    nickname: null,
    timeoutUntil: null,
    joinedAt: new Date(),
  });
  members.set(mKey('srv_1', 'u_mem'), {
    serverId: 'srv_1',
    userId: 'u_mem',
    role: 'MEMBER',
    nickname: null,
    timeoutUntil: null,
    joinedAt: new Date(),
  });

  // @everyone role (no ManageMessages, no ManageRooms, no CreateInvite)
  roles.set('role_everyone', {
    id: 'role_everyone',
    serverId: 'srv_1',
    name: '@everyone',
    color: null,
    position: 0,
    permissions: String(
      DEFAULT_EVERYONE_PERMISSIONS & ~PERMISSIONS.CreateInvite,
    ),
    hoist: false,
    isEveryone: true,
    createdAt: new Date(),
  });

  channels.set('ch_1', {
    id: 'ch_1',
    serverId: 'srv_1',
    name: 'general',
    type: 'TEXT',
    position: 0,
    createdAt: new Date(),
  });
  messages.set('msg_1', {
    id: 'msg_1',
    channelId: 'ch_1',
    authorId: 'u_mem',
    content: 'hello world',
    replyToId: null,
    pinnedAt: null,
    pinnedById: null,
    editedAt: null,
    deletedAt: null,
    createdAt: new Date(),
  });
}

const fakePrisma = {
  user: {
    findUnique: async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      username: where.id,
      email: `${where.id}@example.com`,
      isBot: false,
    }),
  },
  server: {
    findUnique: async ({ where }: { where: { id: string } }) => servers.get(where.id) ?? null,
  },
  serverMember: {
    findUnique: async ({
      where,
    }: {
      where: { serverId_userId: { serverId: string; userId: string } };
    }) => members.get(mKey(where.serverId_userId.serverId, where.serverId_userId.userId)) ?? null,
    update: async ({
      where,
      data,
    }: {
      where: { serverId_userId: { serverId: string; userId: string } };
      data: Partial<FakeMember>;
    }) => {
      const m = members.get(mKey(where.serverId_userId.serverId, where.serverId_userId.userId))!;
      Object.assign(m, data);
      return m;
    },
    delete: async ({
      where,
    }: {
      where: { serverId_userId: { serverId: string; userId: string } };
    }) => {
      members.delete(mKey(where.serverId_userId.serverId, where.serverId_userId.userId));
    },
  },
  role: {
    findFirst: async ({
      where,
    }: {
      where: { id?: string; serverId: string; isEveryone?: boolean };
    }) => {
      for (const r of roles.values()) {
        if (r.serverId !== where.serverId) continue;
        if (where.id && r.id !== where.id) continue;
        if (where.isEveryone !== undefined && r.isEveryone !== where.isEveryone) continue;
        return r;
      }
      return null;
    },
    findMany: async ({ where }: { where: { serverId: string } }) =>
      Array.from(roles.values()).filter((r) => r.serverId === where.serverId),
    create: async ({ data }: { data: Omit<FakeRole, 'createdAt'> }) => {
      const r: FakeRole = { ...data, createdAt: new Date() };
      roles.set(r.id, r);
      return r;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<FakeRole> }) => {
      const r = roles.get(where.id)!;
      Object.assign(r, data);
      return r;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      roles.delete(where.id);
    },
  },
  memberRole: {
    findMany: async ({ where }: { where: { serverId: string; userId: string } }) =>
      Array.from(memberRoles.values())
        .filter((mr) => mr.serverId === where.serverId && mr.userId === where.userId)
        .map((mr) => ({ ...mr, role: roles.get(mr.roleId)! })),
    upsert: async ({ create }: { create: FakeMemberRole }) => {
      memberRoles.set(mrKey(create.serverId, create.userId, create.roleId), create);
      return create;
    },
    deleteMany: async ({ where }: { where: FakeMemberRole }) => {
      memberRoles.delete(mrKey(where.serverId, where.userId, where.roleId));
      return { count: 1 };
    },
  },
  roomOverwrite: {
    findMany: async ({ where }: { where: { channelId: string } }) =>
      Array.from(overwrites.values()).filter((ow) => ow.channelId === where.channelId),
    upsert: async ({
      create,
      update,
    }: {
      create: FakeOverwrite;
      update: { allow: string; deny: string };
    }) => {
      const key = owKey(create.channelId, create.targetType, create.targetId);
      const existing = overwrites.get(key);
      if (existing) {
        Object.assign(existing, update);
        return existing;
      }
      overwrites.set(key, create);
      return create;
    },
  },
  channel: {
    findUnique: async ({ where }: { where: { id: string } }) => channels.get(where.id) ?? null,
    findFirst: async ({ where }: { where: { serverId: string } }) =>
      Array.from(channels.values())
        .filter((c) => c.serverId === where.serverId)
        .sort((a, b) => b.position - a.position)[0] ?? null,
    create: async ({ data }: { data: Omit<FakeChannel, 'createdAt'> }) => {
      const c: FakeChannel = { ...data, createdAt: new Date() };
      channels.set(c.id, c);
      return c;
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<FakeChannel> }) => {
      const c = channels.get(where.id)!;
      Object.assign(c, data);
      return c;
    },
    delete: async ({ where }: { where: { id: string } }) => {
      channels.delete(where.id);
    },
  },
  message: {
    findUnique: async ({ where }: { where: { id: string } }) => {
      const m = messages.get(where.id);
      if (!m) return null;
      return { ...m, channel: { serverId: channels.get(m.channelId)!.serverId } };
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: { id: string; channelId: string; deletedAt?: null };
      data: Partial<FakeMessage>;
    }) => {
      const m = messages.get(where.id);
      if (!m || m.channelId !== where.channelId) return { count: 0 };
      Object.assign(m, data);
      return { count: 1 };
    },
    update: async ({ where, data }: { where: { id: string }; data: Partial<FakeMessage> }) => {
      const m = messages.get(where.id)!;
      Object.assign(m, data);
      return m;
    },
  },
  auditLogEntry: {
    create: async ({ data }: { data: { id: string; serverId: string; actorId: string; action: string } }) => {
      auditLogs.push(data);
      return data;
    },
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

describe('F2 computePermissions enforcement (custom roles & room overwrites)', () => {
  let app: Express;
  let ownerJwt: string;
  let modJwt: string;
  let memJwt: string;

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

  beforeEach(() => {
    resetDb();
    ownerJwt = signAccessTokenFn({ sub: 'u_owner', username: 'owner', email: 'owner@example.com' });
    modJwt = signAccessTokenFn({ sub: 'u_mod', username: 'mod', email: 'mod@example.com' });
    memJwt = signAccessTokenFn({ sub: 'u_mem', username: 'mem', email: 'mem@example.com' });
  });

  it('allows a MEMBER with a custom role granting ManageMessages & ManageRooms, denies without it', async () => {
    // Before custom role: denied
    const deniedPin = await request(app)
      .post('/api/v1/channels/ch_1/pins/msg_1')
      .set('Authorization', `Bearer ${modJwt}`);
    expect(deniedPin.status).toBe(403);

    const deniedRename = await request(app)
      .patch('/api/v1/channels/ch_1')
      .set('Authorization', `Bearer ${modJwt}`)
      .send({ name: 'mod-renamed' });
    expect(deniedRename.status).toBe(403);

    // Owner creates custom Moderator role with ManageMessages | ManageRooms
    const roleRes = await request(app)
      .post('/api/v1/servers/srv_1/roles')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({
        name: 'Moderator',
        permissions: String(PERMISSIONS.ManageMessages | PERMISSIONS.ManageRooms),
      });
    expect(roleRes.status).toBe(201);
    const modRoleId = roleRes.body.role.id as string;

    // Assign custom role to u_mod (who still has legacy enum role='MEMBER')
    const assignRes = await request(app)
      .post(`/api/v1/servers/srv_1/roles/${modRoleId}/members/u_mod`)
      .set('Authorization', `Bearer ${ownerJwt}`);
    expect(assignRes.status).toBe(204);

    // Now u_mod IS allowed to pin and rename rooms
    const allowedPin = await request(app)
      .post('/api/v1/channels/ch_1/pins/msg_1')
      .set('Authorization', `Bearer ${modJwt}`);
    expect(allowedPin.status).toBe(204);

    const allowedRename = await request(app)
      .patch('/api/v1/channels/ch_1')
      .set('Authorization', `Bearer ${modJwt}`)
      .send({ name: 'mod-renamed' });
    expect(allowedRename.status).toBe(200);

    // Still denied CreateInvite (not granted on role or @everyone)
    const deniedInvite = await request(app)
      .post('/api/v1/servers/srv_1/invites')
      .set('Authorization', `Bearer ${modJwt}`)
      .send({});
    expect(deniedInvite.status).toBe(403);
  });

  it('applies room overwrites: denies a role permission in a specific room and allows member override', async () => {
    // Give u_mod a custom role with ManageMessages
    const modRoleId = 'role_mod';
    roles.set(modRoleId, {
      id: modRoleId,
      serverId: 'srv_1',
      name: 'Mod',
      color: null,
      position: 5,
      permissions: String(PERMISSIONS.ManageMessages),
      hoist: false,
      isEveryone: false,
      createdAt: new Date(),
    });
    memberRoles.set(mrKey('srv_1', 'u_mod', modRoleId), {
      serverId: 'srv_1',
      userId: 'u_mod',
      roleId: modRoleId,
    });

    // Room overwrite DENIES ManageMessages for role_mod in ch_1
    const denyRes = await request(app)
      .put('/api/v1/channels/ch_1/overwrites')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({
        targetType: 'role',
        targetId: modRoleId,
        allow: '0',
        deny: String(PERMISSIONS.ManageMessages),
      });
    expect(denyRes.status).toBe(200);

    // u_mod is now DENIED pinning & deleting others' messages in ch_1
    const deniedPin = await request(app)
      .post('/api/v1/channels/ch_1/pins/msg_1')
      .set('Authorization', `Bearer ${modJwt}`);
    expect(deniedPin.status).toBe(403);

    const deniedDelete = await request(app)
      .delete('/api/v1/messages/msg_1')
      .set('Authorization', `Bearer ${modJwt}`);
    expect(deniedDelete.status).toBe(403);

    // Member-level overwrite ALLOWS ManageMessages specifically for u_mod in ch_1
    const allowMemberRes = await request(app)
      .put('/api/v1/channels/ch_1/overwrites')
      .set('Authorization', `Bearer ${ownerJwt}`)
      .send({
        targetType: 'member',
        targetId: 'u_mod',
        allow: String(PERMISSIONS.ManageMessages),
        deny: '0',
      });
    expect(allowMemberRes.status).toBe(200);

    // Member overwrite takes precedence over role deny -> ALLOWED again
    const allowedPin = await request(app)
      .post('/api/v1/channels/ch_1/pins/msg_1')
      .set('Authorization', `Bearer ${modJwt}`);
    expect(allowedPin.status).toBe(204);

    // Regular member still cannot edit room overwrites or change another member's nickname
    const memOverwrite = await request(app)
      .put('/api/v1/channels/ch_1/overwrites')
      .set('Authorization', `Bearer ${memJwt}`)
      .send({ targetType: 'member', targetId: 'u_mem', allow: String(PERMISSIONS.ManageMessages), deny: '0' });
    expect(memOverwrite.status).toBe(403);
  });

  it('ignores ServerMember.role=OWNER/ADMIN so it can never bypass ownerId or computePermissions', async () => {
    // u_mod has legacy role='OWNER' in DB but is NOT server.ownerId and holds NO Role rows
    members.set(mKey('srv_1', 'u_mod'), {
      serverId: 'srv_1',
      userId: 'u_mod',
      role: 'OWNER',
      nickname: null,
      timeoutUntil: null,
      joinedAt: new Date(),
    });
    // u_mem has legacy role='ADMIN' in DB but holds NO Role rows
    members.set(mKey('srv_1', 'u_mem'), {
      serverId: 'srv_1',
      userId: 'u_mem',
      role: 'ADMIN',
      nickname: null,
      timeoutUntil: null,
      joinedAt: new Date(),
    });

    // Neither can delete the Space (ownerId !== userId)
    expect(
      (await request(app).delete('/api/v1/servers/srv_1').set('Authorization', `Bearer ${modJwt}`)).status,
    ).toBe(403);
    expect(
      (await request(app).delete('/api/v1/servers/srv_1').set('Authorization', `Bearer ${memJwt}`)).status,
    ).toBe(403);

    // Neither gets ManageRooms, ManageMessages, or CreateInvite from ServerMember.role alone
    expect(
      (
        await request(app)
          .patch('/api/v1/channels/ch_1')
          .set('Authorization', `Bearer ${modJwt}`)
          .send({ name: 'spoofed' })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/channels/ch_1/pins/msg_1')
          .set('Authorization', `Bearer ${memJwt}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post('/api/v1/servers/srv_1/invites')
          .set('Authorization', `Bearer ${memJwt}`)
          .send({})
      ).status,
    ).toBe(403);
  });
});
