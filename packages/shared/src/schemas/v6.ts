// Shared V6 social & search contract: DMs/GROUP_DMs, friends/block,
// reactions, read state, Tenor GIF proxy, and PostgreSQL full-text search.

import { z } from 'zod';

// --- DMs & GROUP_DMs ---

export const DmChannelTypeSchema = z.enum(['DM', 'GROUP_DM']);
export type DmChannelType = z.infer<typeof DmChannelTypeSchema>;

export const DmParticipantSchema = z.object({
  userId: z.string(),
  username: z.string(),
  isBot: z.boolean(),
});
export type DmParticipant = z.infer<typeof DmParticipantSchema>;

export const CreateDmRequestSchema = z.object({
  recipientUserIds: z.array(z.string()).min(1, 'Select at least one recipient').max(10),
  name: z.string().trim().min(1).max(64).optional(),
});
export type CreateDmRequest = z.infer<typeof CreateDmRequestSchema>;

export const DmChannelPublicSchema = z.object({
  id: z.string(),
  type: DmChannelTypeSchema,
  name: z.string(),
  participants: z.array(DmParticipantSchema),
  createdAt: z.string(),
});
export type DmChannelPublic = z.infer<typeof DmChannelPublicSchema>;

export const DmChannelResponseSchema = z.object({
  channel: DmChannelPublicSchema,
});
export type DmChannelResponse = z.infer<typeof DmChannelResponseSchema>;

export const ListDmsResponseSchema = z.object({
  dms: z.array(DmChannelPublicSchema),
});
export type ListDmsResponse = z.infer<typeof ListDmsResponseSchema>;

// --- Friends & Block ---

export const FriendshipStatusSchema = z.enum(['PENDING', 'ACCEPTED', 'BLOCKED']);
export type FriendshipStatus = z.infer<typeof FriendshipStatusSchema>;

export const FriendUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  isBot: z.boolean(),
});
export type FriendUser = z.infer<typeof FriendUserSchema>;

export const FriendshipItemSchema = z.object({
  id: z.string(),
  status: FriendshipStatusSchema,
  direction: z.enum(['incoming', 'outgoing']),
  user: FriendUserSchema,
  createdAt: z.string(),
});
export type FriendshipItem = z.infer<typeof FriendshipItemSchema>;

export const ListFriendsResponseSchema = z.object({
  friends: z.array(FriendshipItemSchema),
  pending: z.array(FriendshipItemSchema),
  blocked: z.array(FriendshipItemSchema),
});
export type ListFriendsResponse = z.infer<typeof ListFriendsResponseSchema>;

export const SendFriendRequestSchema = z.object({
  username: z.string().trim().min(2).max(32),
});
export type SendFriendRequest = z.infer<typeof SendFriendRequestSchema>;

export const BlockUserRequestSchema = z.object({
  userId: z.string().min(1),
});
export type BlockUserRequest = z.infer<typeof BlockUserRequestSchema>;

// --- Reactions ---

export const ToggleReactionRequestSchema = z.object({
  emoji: z.string().trim().min(1).max(32),
});
export type ToggleReactionRequest = z.infer<typeof ToggleReactionRequestSchema>;

export const ReactionSummarySchema = z.object({
  emoji: z.string(),
  count: z.number().int(),
  userIds: z.array(z.string()),
});
export type ReactionSummary = z.infer<typeof ReactionSummarySchema>;

// --- Read state ---

export const MarkReadRequestSchema = z.object({
  lastReadMessageId: z.string().min(1),
});
export type MarkReadRequest = z.infer<typeof MarkReadRequestSchema>;

export const ReadStatePublicSchema = z.object({
  channelId: z.string(),
  lastReadMessageId: z.string(),
  lastReadAt: z.string(),
});
export type ReadStatePublic = z.infer<typeof ReadStatePublicSchema>;

export const ListReadStatesResponseSchema = z.object({
  readStates: z.array(ReadStatePublicSchema),
});
export type ListReadStatesResponse = z.infer<typeof ListReadStatesResponseSchema>;

// --- GIF picker proxy ---

export const GifItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().url(),
  previewUrl: z.string().url(),
});
export type GifItem = z.infer<typeof GifItemSchema>;

export const GifSearchResponseSchema = z.object({
  gifs: z.array(GifItemSchema),
});
export type GifSearchResponse = z.infer<typeof GifSearchResponseSchema>;

// --- Full-text search ---

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Search query is required').max(200),
  serverId: z.string().optional(),
  channelId: z.string().optional(),
  from: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

export const SearchResultItemSchema = z.object({
  messageId: z.string(),
  channelId: z.string(),
  serverId: z.string().nullable(),
  authorId: z.string(),
  authorUsername: z.string(),
  content: z.string(),
  snippet: z.string(),
  rank: z.number(),
  createdAt: z.string(),
});
export type SearchResultItem = z.infer<typeof SearchResultItemSchema>;

export const SearchResponseSchema = z.object({
  results: z.array(SearchResultItemSchema),
});
export type SearchResponse = z.infer<typeof SearchResponseSchema>;
