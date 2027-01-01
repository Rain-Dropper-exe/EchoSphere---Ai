// Shared V3 workspace API contract: servers, members, RBAC permissions, channels,
// messages (cursor pagination), invites, and bot tokens.
// Exporting ROLE_PERMISSIONS and hasPermission from @echosphere/shared lets the server
// enforce security and the client hide unavailable actions from one source of truth.

import { z } from 'zod';

export const ServerRoleSchema = z.enum(['OWNER', 'ADMIN', 'MEMBER']);
export type ServerRole = z.infer<typeof ServerRoleSchema>;

export const ChannelTypeSchema = z.enum(['TEXT', 'VOICE']);
export type ChannelType = z.infer<typeof ChannelTypeSchema>;

export const BotScopeSchema = z.enum(['read:messages', 'send:messages']);
export type BotScope = z.infer<typeof BotScopeSchema>;

// Named constants for validation limits (no unexplained magic numbers).
export const SERVER_NAME_MIN_LENGTH = 2;
export const SERVER_NAME_MAX_LENGTH = 100;
export const CHANNEL_NAME_MIN_LENGTH = 1;
export const CHANNEL_NAME_MAX_LENGTH = 64;
export const MESSAGE_CONTENT_MIN_LENGTH = 1;
export const MESSAGE_CONTENT_MAX_LENGTH = 2000;
export const MESSAGE_PAGE_DEFAULT_LIMIT = 50;
export const MESSAGE_PAGE_MAX_LIMIT = 100;

// All server-scoped permissions checked by RBAC middleware and UI controls.
export type Permission =
  | 'server:delete'
  | 'member:kick'
  | 'member:change_role'
  | 'channel:manage'
  | 'message:delete_any'
  | 'invite:manage'
  | 'bot:manage';

// Declarative RBAC map: role -> allowed permissions.
// Every role explicitly lists what it can do so auditing access control is effortless.
export const ROLE_PERMISSIONS: Readonly<Record<ServerRole, readonly Permission[]>> = {
  OWNER: [
    'server:delete',
    'member:kick',
    'member:change_role',
    'channel:manage',
    'message:delete_any',
    'invite:manage',
    'bot:manage',
  ],
  ADMIN: [
    'member:kick',
    'channel:manage',
    'message:delete_any',
    'invite:manage',
    'bot:manage',
  ],
  MEMBER: [],
};

export function hasPermission(role: ServerRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

// --- Servers ---

export const CreateServerRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(SERVER_NAME_MIN_LENGTH, `Server name must be at least ${SERVER_NAME_MIN_LENGTH} characters`)
    .max(SERVER_NAME_MAX_LENGTH, `Server name must be at most ${SERVER_NAME_MAX_LENGTH} characters`),
});
export type CreateServerRequest = z.infer<typeof CreateServerRequestSchema>;

export const ServerSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  iconUrl: z.string().nullable(),
  ownerId: z.string(),
  role: ServerRoleSchema,
  createdAt: z.string(),
});
export type ServerSummary = z.infer<typeof ServerSummarySchema>;

export const ListServersResponseSchema = z.object({
  servers: z.array(ServerSummarySchema),
});
export type ListServersResponse = z.infer<typeof ListServersResponseSchema>;

export const ChannelPublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  name: z.string(),
  type: ChannelTypeSchema,
  position: z.number().int(),
  createdAt: z.string(),
});
export type ChannelPublic = z.infer<typeof ChannelPublicSchema>;

export const ServerDetailSchema = ServerSummarySchema.extend({
  channels: z.array(ChannelPublicSchema),
  memberCount: z.number().int(),
});
export type ServerDetail = z.infer<typeof ServerDetailSchema>;

export const CreateServerResponseSchema = z.object({
  server: ServerDetailSchema,
});
export type CreateServerResponse = z.infer<typeof CreateServerResponseSchema>;

// --- Members ---

export const ServerMemberPublicSchema = z.object({
  userId: z.string(),
  username: z.string(),
  isBot: z.boolean(),
  role: ServerRoleSchema,
  joinedAt: z.string(),
});
export type ServerMemberPublic = z.infer<typeof ServerMemberPublicSchema>;

export const ListMembersResponseSchema = z.object({
  members: z.array(ServerMemberPublicSchema),
});
export type ListMembersResponse = z.infer<typeof ListMembersResponseSchema>;

export const ChangeMemberRoleRequestSchema = z.object({
  role: z.enum(['ADMIN', 'MEMBER']),
});
export type ChangeMemberRoleRequest = z.infer<typeof ChangeMemberRoleRequestSchema>;

// --- Channels ---

export const CreateChannelRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .min(CHANNEL_NAME_MIN_LENGTH, 'Channel name is required')
    .max(CHANNEL_NAME_MAX_LENGTH, `Channel name must be at most ${CHANNEL_NAME_MAX_LENGTH} characters`)
    .regex(/^[a-z0-9-]+$/, 'Channel name may only contain lowercase letters, numbers, and hyphens'),
  type: ChannelTypeSchema.default('TEXT'),
});
export type CreateChannelRequest = z.infer<typeof CreateChannelRequestSchema>;

export const RenameChannelRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .min(CHANNEL_NAME_MIN_LENGTH, 'Channel name is required')
    .max(CHANNEL_NAME_MAX_LENGTH, `Channel name must be at most ${CHANNEL_NAME_MAX_LENGTH} characters`)
    .regex(/^[a-z0-9-]+$/, 'Channel name may only contain lowercase letters, numbers, and hyphens'),
});
export type RenameChannelRequest = z.infer<typeof RenameChannelRequestSchema>;

export const ReorderChannelsRequestSchema = z.object({
  channelIds: z.array(z.string()).min(1),
});
export type ReorderChannelsRequest = z.infer<typeof ReorderChannelsRequestSchema>;

export const ListChannelsResponseSchema = z.object({
  channels: z.array(ChannelPublicSchema),
});
export type ListChannelsResponse = z.infer<typeof ListChannelsResponseSchema>;

export const ChannelResponseSchema = z.object({
  channel: ChannelPublicSchema,
});
export type ChannelResponse = z.infer<typeof ChannelResponseSchema>;

// --- Messages ---

export const MessageAuthorSchema = z.object({
  id: z.string(),
  username: z.string(),
  isBot: z.boolean(),
});
export type MessageAuthor = z.infer<typeof MessageAuthorSchema>;

export const MessagePublicSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  authorId: z.string(),
  author: MessageAuthorSchema,
  content: z.string(),
  replyToId: z.string().nullable(),
  editedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type MessagePublic = z.infer<typeof MessagePublicSchema>;

export const SendMessageRequestSchema = z.object({
  content: z
    .string()
    .trim()
    .min(MESSAGE_CONTENT_MIN_LENGTH, 'Message cannot be empty')
    .max(MESSAGE_CONTENT_MAX_LENGTH, `Message must be at most ${MESSAGE_CONTENT_MAX_LENGTH} characters`),
  replyToId: z.string().optional(),
});
export type SendMessageRequest = z.infer<typeof SendMessageRequestSchema>;

export const EditMessageRequestSchema = z.object({
  content: z
    .string()
    .trim()
    .min(MESSAGE_CONTENT_MIN_LENGTH, 'Message cannot be empty')
    .max(MESSAGE_CONTENT_MAX_LENGTH, `Message must be at most ${MESSAGE_CONTENT_MAX_LENGTH} characters`),
});
export type EditMessageRequest = z.infer<typeof EditMessageRequestSchema>;

export const ListMessagesQuerySchema = z.object({
  before: z.string().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MESSAGE_PAGE_MAX_LIMIT)
    .default(MESSAGE_PAGE_DEFAULT_LIMIT),
});
export type ListMessagesQuery = z.infer<typeof ListMessagesQuerySchema>;

export const ListMessagesResponseSchema = z.object({
  messages: z.array(MessagePublicSchema),
  nextCursor: z.string().nullable(),
});
export type ListMessagesResponse = z.infer<typeof ListMessagesResponseSchema>;

export const MessageResponseSchema = z.object({
  message: MessagePublicSchema,
});
export type MessageResponse = z.infer<typeof MessageResponseSchema>;

// --- Invites ---

export const CreateInviteRequestSchema = z.object({
  expiresInHours: z.coerce.number().int().positive().max(24 * 30).optional(),
  maxUses: z.coerce.number().int().positive().max(1000).optional(),
});
export type CreateInviteRequest = z.infer<typeof CreateInviteRequestSchema>;

export const InvitePublicSchema = z.object({
  id: z.string(),
  code: z.string(),
  serverId: z.string(),
  createdById: z.string(),
  expiresAt: z.string().nullable(),
  maxUses: z.number().int().nullable(),
  uses: z.number().int(),
  createdAt: z.string(),
});
export type InvitePublic = z.infer<typeof InvitePublicSchema>;

export const InviteResponseSchema = z.object({
  invite: InvitePublicSchema,
});
export type InviteResponse = z.infer<typeof InviteResponseSchema>;

export const ListInvitesResponseSchema = z.object({
  invites: z.array(InvitePublicSchema),
});
export type ListInvitesResponse = z.infer<typeof ListInvitesResponseSchema>;

export const JoinInviteResponseSchema = z.object({
  server: ServerSummarySchema,
});
export type JoinInviteResponse = z.infer<typeof JoinInviteResponseSchema>;

// --- Bots ---

export const CreateBotRequestSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, 'Bot name must be at least 2 characters')
    .max(32, 'Bot name must be at most 32 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Bot name may only contain letters, numbers, dots, underscores, and hyphens'),
  scopes: z.array(BotScopeSchema).min(1, 'Select at least one scope'),
});
export type CreateBotRequest = z.infer<typeof CreateBotRequestSchema>;

export const BotPublicSchema = z.object({
  id: z.string(),
  userId: z.string(),
  username: z.string(),
  serverId: z.string(),
  scopes: z.array(BotScopeSchema),
  createdAt: z.string(),
  revokedAt: z.string().nullable(),
});
export type BotPublic = z.infer<typeof BotPublicSchema>;

export const CreateBotResponseSchema = z.object({
  bot: BotPublicSchema,
  // Returned ONCE on creation; only the SHA-256 hash is stored in PostgreSQL.
  token: z.string(),
});
export type CreateBotResponse = z.infer<typeof CreateBotResponseSchema>;

export const ListBotsResponseSchema = z.object({
  bots: z.array(BotPublicSchema),
});
export type ListBotsResponse = z.infer<typeof ListBotsResponseSchema>;
