// Shared V4 real-time contract: domain events published to the Redis Stream ("events"),
// Socket.IO event names, and presence/typing payloads used by both server and client.

import { z } from 'zod';
import {
  ChannelPublicSchema,
  MessagePublicSchema,
  ServerMemberPublicSchema,
} from './workspace.js';

// Centralized event name constants so server emitters and client listeners never drift.
export const SOCKET_EVENTS = {
  // Client -> Server
  CHANNEL_JOIN: 'channel:join',
  CHANNEL_LEAVE: 'channel:leave',
  TYPING_START: 'typing:start',
  PRESENCE_HEARTBEAT: 'presence:heartbeat',
  PRESENCE_LIST: 'presence:list',

  // Server -> Client
  PRESENCE_UPDATE: 'presence:update',
  TYPING_UPDATE: 'typing:update',

  // Domain events fanned out from the Redis Stream "events"
  MESSAGE_CREATED: 'message.created',
  MESSAGE_UPDATED: 'message.updated',
  MESSAGE_DELETED: 'message.deleted',
  CHANNEL_CREATED: 'channel.created',
  CHANNEL_UPDATED: 'channel.updated',
  CHANNEL_DELETED: 'channel.deleted',
  MEMBER_JOINED: 'member.joined',
  MEMBER_LEFT: 'member.left',
  NOTIFICATION_CREATED: 'notification.created',
  COMMAND_INVOKED: 'command.invoked',
  REACTION_ADDED: 'reaction.added',
  REACTION_REMOVED: 'reaction.removed',
  READ_STATE_UPDATED: 'read_state.updated',
} as const;

// --- Presence & typing payloads ---

export const PresenceStatusSchema = z.enum(['online', 'offline']);
export type PresenceStatus = z.infer<typeof PresenceStatusSchema>;

export const PresenceUpdatePayloadSchema = z.object({
  serverId: z.string(),
  userId: z.string(),
  status: PresenceStatusSchema,
});
export type PresenceUpdatePayload = z.infer<typeof PresenceUpdatePayloadSchema>;

export const PresenceListResponseSchema = z.object({
  serverId: z.string(),
  onlineUserIds: z.array(z.string()),
});
export type PresenceListResponse = z.infer<typeof PresenceListResponseSchema>;

export const TypingStartPayloadSchema = z.object({
  channelId: z.string(),
});
export type TypingStartPayload = z.infer<typeof TypingStartPayloadSchema>;

export const TypingUpdatePayloadSchema = z.object({
  channelId: z.string(),
  userId: z.string(),
  username: z.string(),
  expiresAt: z.number().int(),
});
export type TypingUpdatePayload = z.infer<typeof TypingUpdatePayloadSchema>;

export const ChannelRoomPayloadSchema = z.object({
  channelId: z.string(),
});
export type ChannelRoomPayload = z.infer<typeof ChannelRoomPayloadSchema>;

// --- Domain event discriminated union (stored in Redis Stream "events") ---

export const MessageCreatedEventSchema = z.object({
  type: z.literal('message.created'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    message: MessagePublicSchema,
  }),
});

export const MessageUpdatedEventSchema = z.object({
  type: z.literal('message.updated'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    message: MessagePublicSchema,
  }),
});

export const MessageDeletedEventSchema = z.object({
  type: z.literal('message.deleted'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    channelId: z.string(),
    messageId: z.string(),
  }),
});

export const ChannelCreatedEventSchema = z.object({
  type: z.literal('channel.created'),
  occurredAt: z.string(),
  payload: z.object({
    channel: ChannelPublicSchema,
  }),
});

export const ChannelUpdatedEventSchema = z.object({
  type: z.literal('channel.updated'),
  occurredAt: z.string(),
  payload: z.object({
    channel: ChannelPublicSchema,
  }),
});

export const ChannelDeletedEventSchema = z.object({
  type: z.literal('channel.deleted'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    channelId: z.string(),
  }),
});

export const MemberJoinedEventSchema = z.object({
  type: z.literal('member.joined'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    member: ServerMemberPublicSchema,
  }),
});

export const MemberLeftEventSchema = z.object({
  type: z.literal('member.left'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    userId: z.string(),
  }),
});

export const NotificationCreatedEventSchema = z.object({
  type: z.literal('notification.created'),
  occurredAt: z.string(),
  payload: z.object({
    userId: z.string(),
    notificationId: z.string(),
    serverId: z.string(),
    channelId: z.string(),
    messageId: z.string(),
    notificationType: z.enum(['mention', 'everyone']),
    excerpt: z.string(),
  }),
});

export const CommandInvokedEventSchema = z.object({
  type: z.literal('command.invoked'),
  occurredAt: z.string(),
  payload: z.object({
    serverId: z.string(),
    channelId: z.string(),
    messageId: z.string(),
    invokedByUserId: z.string(),
    commandName: z.string(),
    args: z.string(),
  }),
});

export const ReactionAddedEventSchema = z.object({
  type: z.literal('reaction.added'),
  occurredAt: z.string(),
  payload: z.object({
    channelId: z.string(),
    messageId: z.string(),
    userId: z.string(),
    emoji: z.string(),
  }),
});

export const ReactionRemovedEventSchema = z.object({
  type: z.literal('reaction.removed'),
  occurredAt: z.string(),
  payload: z.object({
    channelId: z.string(),
    messageId: z.string(),
    userId: z.string(),
    emoji: z.string(),
  }),
});

export const ReadStateUpdatedEventSchema = z.object({
  type: z.literal('read_state.updated'),
  occurredAt: z.string(),
  payload: z.object({
    userId: z.string(),
    channelId: z.string(),
    lastReadMessageId: z.string(),
  }),
});

export const DomainEventSchema = z.discriminatedUnion('type', [
  MessageCreatedEventSchema,
  MessageUpdatedEventSchema,
  MessageDeletedEventSchema,
  ChannelCreatedEventSchema,
  ChannelUpdatedEventSchema,
  ChannelDeletedEventSchema,
  MemberJoinedEventSchema,
  MemberLeftEventSchema,
  NotificationCreatedEventSchema,
  CommandInvokedEventSchema,
  ReactionAddedEventSchema,
  ReactionRemovedEventSchema,
  ReadStateUpdatedEventSchema,
]);

export type DomainEvent = z.infer<typeof DomainEventSchema>;
export type DomainEventType = DomainEvent['type'];
