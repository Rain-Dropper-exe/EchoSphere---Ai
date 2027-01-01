// Socket.IO server setup with JWT/bot handshake auth, room authorization,
// multi-tab Redis presence, typing indicators, optional Redis adapter, and
// Redis Stream domain event fanout.

import type { Server as HttpServer } from 'node:http';
import {
  ChannelRoomPayloadSchema,
  SOCKET_EVENTS,
  TypingStartPayloadSchema,
  type DomainEvent,
  type PresenceListResponse,
  type PresenceUpdatePayload,
  type TypingUpdatePayload,
} from '@echosphere/shared';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { startEventConsumer, stopEventConsumer } from '../events/eventBus.js';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { hashTokenSecret, verifyAccessToken } from '../lib/tokens.js';
import type { AuthenticatedUser } from '../middleware/requireAuth.js';
import {
  listOnlineUsersInServer,
  markSocketOffline,
  markSocketOnline,
  markUserTyping,
  refreshSocketHeartbeat,
} from './presence.js';
import { registerVoiceHandlers } from './voiceSignaling.js';

export const roomNames = {
  user: (userId: string) => `user:${userId}`,
  server: (serverId: string) => `server:${serverId}`,
  channel: (channelId: string) => `channel:${channelId}`,
};

interface SocketData {
  authUser: AuthenticatedUser;
  serverIds: string[];
}

// Authenticates either a human JWT or a `Bot <token>` from the Socket.IO handshake.
export async function authenticateSocketToken(rawToken: string): Promise<AuthenticatedUser> {
  const token = rawToken.trim();
  if (!token) {
    throw new Error('Missing authentication token');
  }

  if (token.startsWith('Bot ')) {
    const rawBotToken = token.slice(4).trim();
    const tokenHash = hashTokenSecret(rawBotToken);
    const botToken = await prisma.botToken.findUnique({
      where: { tokenHash },
      include: {
        user: { select: { id: true, username: true, email: true, isBot: true } },
      },
    });
    if (!botToken || botToken.revokedAt !== null || !botToken.user.isBot) {
      throw new Error('Invalid or revoked bot token');
    }
    return {
      id: botToken.user.id,
      username: botToken.user.username,
      email: botToken.user.email,
      isBot: true,
      scopes: botToken.scopes,
      botServerId: botToken.serverId,
    };
  }

  const jwtPayload = verifyAccessToken(token.replace(/^Bearer\s+/i, ''));
  return {
    id: jwtPayload.sub,
    username: jwtPayload.username,
    email: jwtPayload.email,
    isBot: false,
    scopes: [],
  };
}

// Routes a typed domain event from the Redis Stream into the right Socket.IO rooms.
export function broadcastDomainEvent(io: SocketIOServer, event: DomainEvent): void {
  switch (event.type) {
    case 'message.created':
    case 'message.updated':
      io.to(roomNames.channel(event.payload.message.channelId)).emit(event.type, event.payload);
      break;
    case 'message.deleted':
      io.to(roomNames.channel(event.payload.channelId)).emit(event.type, event.payload);
      break;
    case 'channel.created':
    case 'channel.updated':
      io.to(roomNames.server(event.payload.channel.serverId)).emit(event.type, event.payload);
      break;
    case 'channel.deleted':
      io.to(roomNames.server(event.payload.serverId)).emit(event.type, event.payload);
      break;
    case 'member.joined':
    case 'member.left':
    case 'command.invoked':
      io.to(roomNames.server(event.payload.serverId)).emit(event.type, event.payload);
      break;
    case 'notification.created':
    case 'read_state.updated':
      io.to(roomNames.user(event.payload.userId)).emit(event.type, event.payload);
      break;
    case 'reaction.added':
    case 'reaction.removed':
      io.to(roomNames.channel(event.payload.channelId)).emit(event.type, event.payload);
      break;
  }
}

export interface SocketRuntime {
  io: SocketIOServer;
  close: () => Promise<void>;
}

export function attachSocketServer(httpServer: HttpServer): SocketRuntime {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    },
  });

  // Optional Redis adapter shares rooms and broadcasts across multiple server instances.
  let pubClient: ReturnType<typeof redis.duplicate> | null = null;
  let subClient: ReturnType<typeof redis.duplicate> | null = null;

  if (env.SOCKET_REDIS_ADAPTER) {
    // Override lazyConnect/enableOfflineQueue inherited from the main Redis client so
    // Socket.IO's RedisAdapter can issue psubscribe immediately on startup without crashing.
    pubClient = redis.duplicate({ lazyConnect: false, enableOfflineQueue: true });
    subClient = redis.duplicate({ lazyConnect: false, enableOfflineQueue: true });
    pubClient.on('error', (err: Error) => logger.warn({ err }, 'Socket.IO adapter pub error'));
    subClient.on('error', (err: Error) => logger.warn({ err }, 'Socket.IO adapter sub error'));
    io.adapter(createAdapter(pubClient, subClient));
    logger.info('Socket.IO Redis adapter enabled');
  } else {
    logger.warn('Socket.IO Redis adapter DISABLED (single-instance mode)');
  }

  // Handshake authentication middleware runs before every connection.
  io.use(async (socket: Socket, next: (err?: Error) => void) => {
    try {
      const authToken =
        typeof socket.handshake.auth.token === 'string'
          ? socket.handshake.auth.token
          : typeof socket.handshake.headers.authorization === 'string'
            ? socket.handshake.headers.authorization
            : '';

      const authUser = await authenticateSocketToken(authToken);
      (socket.data as SocketData).authUser = authUser;
      (socket.data as SocketData).serverIds = [];
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', async (socket: Socket) => {
    const data = socket.data as SocketData;
    const { authUser } = data;

    try {
      const memberships = await prisma.serverMember.findMany({
        where: { userId: authUser.id },
        select: { serverId: true },
      });
      const serverIds = memberships.map((m: { serverId: string }) => m.serverId);
      data.serverIds = serverIds;

      await socket.join(roomNames.user(authUser.id));
      for (const serverId of serverIds) {
        await socket.join(roomNames.server(serverId));
      }

      const { wentOnline } = await markSocketOnline(authUser.id, socket.id, serverIds);
      if (wentOnline) {
        for (const serverId of serverIds) {
          const payload: PresenceUpdatePayload = {
            serverId,
            userId: authUser.id,
            status: 'online',
          };
          io.to(roomNames.server(serverId)).emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
        }
      }
    } catch (err) {
      logger.warn({ err, userId: authUser.id }, 'Socket setup error');
    }

    socket.on(SOCKET_EVENTS.CHANNEL_JOIN, async (raw: unknown, ack?: (res: { ok: boolean }) => void) => {
      const parsed = ChannelRoomPayloadSchema.safeParse(raw);
      if (!parsed.success) {
        ack?.({ ok: false });
        return;
      }

      const channel = await prisma.channel.findUnique({
        where: { id: parsed.data.channelId },
        select: { id: true, serverId: true },
      });
      if (!channel) {
        ack?.({ ok: false });
        return;
      }

      if (channel.serverId) {
        const member = await prisma.serverMember.findUnique({
          where: {
            serverId_userId: { serverId: channel.serverId, userId: authUser.id },
          },
          select: { role: true },
        });
        if (!member) {
          ack?.({ ok: false });
          return;
        }

        // Ensure socket is also in the server room in case the user just joined via invite.
        if (!data.serverIds.includes(channel.serverId)) {
          data.serverIds.push(channel.serverId);
          await socket.join(roomNames.server(channel.serverId));
        }
      } else {
        const dmMember = await prisma.channelMember.findUnique({
          where: { channelId_userId: { channelId: channel.id, userId: authUser.id } },
          select: { userId: true },
        });
        if (!dmMember) {
          ack?.({ ok: false });
          return;
        }
      }

      await socket.join(roomNames.channel(channel.id));
      ack?.({ ok: true });
    });

    socket.on(SOCKET_EVENTS.CHANNEL_LEAVE, async (raw: unknown) => {
      const parsed = ChannelRoomPayloadSchema.safeParse(raw);
      if (!parsed.success) return;
      await socket.leave(roomNames.channel(parsed.data.channelId));
    });

    socket.on(SOCKET_EVENTS.TYPING_START, async (raw: unknown) => {
      const parsed = TypingStartPayloadSchema.safeParse(raw);
      if (!parsed.success) return;

      const channel = await prisma.channel.findUnique({
        where: { id: parsed.data.channelId },
        select: { id: true, serverId: true },
      });
      if (!channel) return;

      if (channel.serverId) {
        const member = await prisma.serverMember.findUnique({
          where: { serverId_userId: { serverId: channel.serverId, userId: authUser.id } },
          select: { role: true },
        });
        if (!member) return;
      } else {
        const dmMember = await prisma.channelMember.findUnique({
          where: { channelId_userId: { channelId: channel.id, userId: authUser.id } },
          select: { userId: true },
        });
        if (!dmMember) return;
      }

      const expiresAt = await markUserTyping(channel.id, authUser.id);
      const payload: TypingUpdatePayload = {
        channelId: channel.id,
        userId: authUser.id,
        username: authUser.username,
        expiresAt,
      };
      socket.to(roomNames.channel(channel.id)).emit(SOCKET_EVENTS.TYPING_UPDATE, payload);
    });

    socket.on(SOCKET_EVENTS.PRESENCE_HEARTBEAT, async () => {
      await refreshSocketHeartbeat(authUser.id, socket.id);
    });

    socket.on(
      SOCKET_EVENTS.PRESENCE_LIST,
      async (raw: unknown, ack?: (res: PresenceListResponse) => void) => {
        if (!raw || typeof raw !== 'object' || !('serverId' in raw)) return;
        const serverId = String((raw as { serverId: unknown }).serverId);
        const member = await prisma.serverMember.findUnique({
          where: { serverId_userId: { serverId, userId: authUser.id } },
          select: { role: true },
        });
        if (!member) return;
        const onlineUserIds = await listOnlineUsersInServer(serverId);
        ack?.({ serverId, onlineUserIds });
      },
    );

    // Register V7 WebRTC voice/video/screen-share signaling handlers.
    registerVoiceHandlers(io, socket, authUser);

    socket.on('disconnect', async () => {
      try {
        const { wentOffline } = await markSocketOffline(authUser.id, socket.id, data.serverIds);
        if (wentOffline) {
          for (const serverId of data.serverIds) {
            const payload: PresenceUpdatePayload = {
              serverId,
              userId: authUser.id,
              status: 'offline',
            };
            io.to(roomNames.server(serverId)).emit(SOCKET_EVENTS.PRESENCE_UPDATE, payload);
          }
        }
      } catch (err) {
        logger.warn({ err, userId: authUser.id }, 'Socket disconnect cleanup error');
      }
    });
  });

  // Start tailing the Redis Stream "events" and emitting to Socket.IO rooms.
  startEventConsumer((event) => {
    broadcastDomainEvent(io, event);
  });

  return {
    io,
    close: async () => {
      await stopEventConsumer();
      await new Promise<void>((resolve) => io.close(() => resolve()));
      await Promise.all([
        pubClient?.quit().catch(() => pubClient?.disconnect()),
        subClient?.quit().catch(() => subClient?.disconnect()),
      ]);
    },
  };
}
