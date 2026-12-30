// Multi-tab safe presence and typing indicator helpers backed by Redis.
// Each browser tab registers its own socketId under `presence:sockets:<userId>`
// with a heartbeat TTL so closing 1 of 2 open tabs keeps the user online.

import { redis } from '../lib/redis.js';
import { redisKeys } from '../lib/redisKeys.js';

export const PRESENCE_TAB_TTL_SECONDS = 35;
export const PRESENCE_SET_TTL_SECONDS = 60;
export const TYPING_TTL_SECONDS = 5;

export interface PresenceRedisLike {
  set: (key: string, value: string, mode: 'EX', ttl: number) => Promise<unknown>;
  del: (key: string) => Promise<unknown>;
  sadd: (key: string, member: string) => Promise<number>;
  srem: (key: string, member: string) => Promise<number>;
  scard: (key: string) => Promise<number>;
  smembers: (key: string) => Promise<string[]>;
  expire: (key: string, ttl: number) => Promise<unknown>;
}

// Marks a tab/socket online. Returns `wentOnline = true` only on the user's FIRST active tab.
export async function markSocketOnline(
  userId: string,
  socketId: string,
  serverIds: string[],
  client: PresenceRedisLike = redis,
): Promise<{ wentOnline: boolean }> {
  const tabKey = redisKeys.presenceTab(userId, socketId);
  const socketsKey = redisKeys.presenceSockets(userId);

  const countBefore = await client.scard(socketsKey);
  await client.set(tabKey, '1', 'EX', PRESENCE_TAB_TTL_SECONDS);
  await client.sadd(socketsKey, socketId);
  await client.expire(socketsKey, PRESENCE_SET_TTL_SECONDS);

  for (const serverId of serverIds) {
    await client.sadd(redisKeys.presenceServer(serverId), userId);
  }

  return { wentOnline: countBefore === 0 };
}

// Refreshes the heartbeat TTL for an active tab/socket.
export async function refreshSocketHeartbeat(
  userId: string,
  socketId: string,
  client: PresenceRedisLike = redis,
): Promise<void> {
  await client.set(
    redisKeys.presenceTab(userId, socketId),
    '1',
    'EX',
    PRESENCE_TAB_TTL_SECONDS,
  );
  await client.expire(redisKeys.presenceSockets(userId), PRESENCE_SET_TTL_SECONDS);
}

// Removes a disconnected tab/socket. Returns `wentOffline = true` only when the LAST tab closes.
export async function markSocketOffline(
  userId: string,
  socketId: string,
  serverIds: string[],
  client: PresenceRedisLike = redis,
): Promise<{ wentOffline: boolean }> {
  const tabKey = redisKeys.presenceTab(userId, socketId);
  const socketsKey = redisKeys.presenceSockets(userId);

  await client.del(tabKey);
  await client.srem(socketsKey, socketId);
  const remaining = await client.scard(socketsKey);

  if (remaining === 0) {
    for (const serverId of serverIds) {
      await client.srem(redisKeys.presenceServer(serverId), userId);
    }
    return { wentOffline: true };
  }

  return { wentOffline: false };
}

export async function listOnlineUsersInServer(
  serverId: string,
  client: PresenceRedisLike = redis,
): Promise<string[]> {
  return client.smembers(redisKeys.presenceServer(serverId));
}

export async function markUserTyping(
  channelId: string,
  userId: string,
  client: PresenceRedisLike = redis,
): Promise<number> {
  const expiresAt = Date.now() + TYPING_TTL_SECONDS * 1000;
  await client.set(redisKeys.typing(channelId, userId), '1', 'EX', TYPING_TTL_SECONDS);
  return expiresAt;
}
