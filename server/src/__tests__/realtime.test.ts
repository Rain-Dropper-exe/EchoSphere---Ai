// Automated Vitest tests for V4 real-time primitives:
// Redis Stream event bus publish/parse roundtrip, multi-tab presence counting,
// typing indicator TTL, and Socket.IO room event routing.

import type { DomainEvent } from '@echosphere/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EventBusClient } from '../events/eventBus.js';
import type { PresenceRedisLike } from '../sockets/presence.js';

vi.mock('../lib/prisma.js', () => ({
  prisma: {},
}));

function createFakePresenceRedis(): PresenceRedisLike & {
  strings: Map<string, string>;
  ttls: Map<string, number>;
  sets: Map<string, Set<string>>;
} {
  const strings = new Map<string, string>();
  const ttls = new Map<string, number>();
  const sets = new Map<string, Set<string>>();

  return {
    strings,
    ttls,
    sets,
    set: async (key, value, _mode, ttl) => {
      strings.set(key, value);
      ttls.set(key, ttl);
      return 'OK';
    },
    del: async (key) => {
      strings.delete(key);
      ttls.delete(key);
      return 1;
    },
    sadd: async (key, member) => {
      const s = sets.get(key) ?? new Set<string>();
      const before = s.size;
      s.add(member);
      sets.set(key, s);
      return s.size - before;
    },
    srem: async (key, member) => {
      const s = sets.get(key);
      if (!s || !s.delete(member)) return 0;
      return 1;
    },
    scard: async (key) => sets.get(key)?.size ?? 0,
    smembers: async (key) => Array.from(sets.get(key) ?? []),
    expire: async (key, ttl) => {
      ttls.set(key, ttl);
      return 1;
    },
  };
}

describe('V4 Real-time Event Bus & Multi-Tab Presence', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
  });

  it('publishes a validated DomainEvent to the Redis Stream and parses it back', async () => {
    const { publishEvent, parseEventRecord } = await import('../events/eventBus.js');
    const captured: Array<Array<string | number>> = [];

    const fakeClient: EventBusClient = {
      xadd: async (...args) => {
        captured.push(args);
        return '1700000000000-0';
      },
    };

    const event: DomainEvent = {
      type: 'message.created',
      occurredAt: new Date().toISOString(),
      payload: {
        serverId: 'srv_1',
        message: {
          id: 'msg_1',
          channelId: 'ch_1',
          authorId: 'u_1',
          author: { id: 'u_1', username: 'alice', isBot: false },
          content: 'Hello real-time!',
          replyToId: null,
          editedAt: null,
          createdAt: new Date().toISOString(),
        },
      },
    };

    const id = await publishEvent(event, fakeClient);
    expect(id).toBe('1700000000000-0');
    expect(captured).toHaveLength(1);
    expect(captured[0]![0]).toBe('events');

    const fields = captured[0]!.slice(5).map(String);
    const parsed = parseEventRecord(fields);
    expect(parsed).toEqual(event);
  });

  it('tracks multi-tab presence accurately (stays online until the LAST tab closes)', async () => {
    const {
      markSocketOnline,
      markSocketOffline,
      refreshSocketHeartbeat,
      listOnlineUsersInServer,
      PRESENCE_TAB_TTL_SECONDS,
    } = await import('../sockets/presence.js');

    const fakeRedis = createFakePresenceRedis();
    const serverIds = ['srv_1', 'srv_2'];

    // Tab 1 opens -> transitions offline -> online
    const tab1 = await markSocketOnline('u_alice', 'sock_1', serverIds, fakeRedis);
    expect(tab1.wentOnline).toBe(true);
    expect(await listOnlineUsersInServer('srv_1', fakeRedis)).toEqual(['u_alice']);

    // Tab 2 opens -> already online
    const tab2 = await markSocketOnline('u_alice', 'sock_2', serverIds, fakeRedis);
    expect(tab2.wentOnline).toBe(false);

    // Heartbeat refreshes TTL
    await refreshSocketHeartbeat('u_alice', 'sock_1', fakeRedis);
    expect(fakeRedis.ttls.get('presence:tab:u_alice:sock_1')).toBe(PRESENCE_TAB_TTL_SECONDS);

    // Closing tab 1 keeps Alice online because tab 2 is still open
    const close1 = await markSocketOffline('u_alice', 'sock_1', serverIds, fakeRedis);
    expect(close1.wentOffline).toBe(false);
    expect(await listOnlineUsersInServer('srv_1', fakeRedis)).toEqual(['u_alice']);

    // Closing tab 2 transitions Alice offline across all servers
    const close2 = await markSocketOffline('u_alice', 'sock_2', serverIds, fakeRedis);
    expect(close2.wentOffline).toBe(true);
    expect(await listOnlineUsersInServer('srv_1', fakeRedis)).toEqual([]);
    expect(await listOnlineUsersInServer('srv_2', fakeRedis)).toEqual([]);
  });

  it('sets a short TTL typing indicator key', async () => {
    const { markUserTyping, TYPING_TTL_SECONDS } = await import('../sockets/presence.js');
    const fakeRedis = createFakePresenceRedis();

    const expiresAt = await markUserTyping('ch_1', 'u_alice', fakeRedis);
    expect(expiresAt).toBeGreaterThan(Date.now());
    expect(fakeRedis.ttls.get('typing:ch_1:u_alice')).toBe(TYPING_TTL_SECONDS);
  });

  it('routes domain events to the correct Socket.IO rooms', async () => {
    const { broadcastDomainEvent, roomNames } = await import('../sockets/socketServer.js');
    const emitMock = vi.fn();
    const toMock = vi.fn(() => ({ emit: emitMock }));
    const fakeIo = { to: toMock } as unknown as Parameters<typeof broadcastDomainEvent>[0];

    broadcastDomainEvent(fakeIo, {
      type: 'message.deleted',
      occurredAt: new Date().toISOString(),
      payload: { serverId: 'srv_1', channelId: 'ch_9', messageId: 'msg_1' },
    });

    expect(toMock).toHaveBeenCalledWith(roomNames.channel('ch_9'));
    expect(emitMock).toHaveBeenCalledWith('message.deleted', {
      serverId: 'srv_1',
      channelId: 'ch_9',
      messageId: 'msg_1',
    });

    broadcastDomainEvent(fakeIo, {
      type: 'channel.deleted',
      occurredAt: new Date().toISOString(),
      payload: { serverId: 'srv_1', channelId: 'ch_9' },
    });

    expect(toMock).toHaveBeenCalledWith(roomNames.server('srv_1'));
    expect(emitMock).toHaveBeenCalledWith('channel.deleted', {
      serverId: 'srv_1',
      channelId: 'ch_9',
    });
  });

  it('drops malformed domain event payloads safely and rejects empty socket tokens', async () => {
    const { parseEventRecord } = await import('../events/eventBus.js');
    expect(parseEventRecord(['payload', JSON.stringify({ type: 'unknown.event' })])).toBeNull();
    expect(parseEventRecord(['type', 'message.created'])).toBeNull();

    const { authenticateSocketToken } = await import('../sockets/socketServer.js');
    await expect(authenticateSocketToken('')).rejects.toThrow('Missing authentication token');
    await expect(authenticateSocketToken('not-a-valid-jwt')).rejects.toThrow();
  });
});
