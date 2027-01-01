// Shared P5 contract: threads, pinned messages, SSRF-safe link previews,
// and filtered search query tokens (`from:`, `in:`, `has:`).

import { z } from 'zod';

// --- Threads ---

export const CreateThreadRequestSchema = z.object({
  parentMessageId: z.string().min(1),
  name: z.string().trim().min(1).max(80),
});
export type CreateThreadRequest = z.infer<typeof CreateThreadRequestSchema>;

export const ThreadPublicSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  parentMessageId: z.string(),
  name: z.string(),
  createdById: z.string(),
  archivedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type ThreadPublic = z.infer<typeof ThreadPublicSchema>;

export const ListThreadsResponseSchema = z.object({
  threads: z.array(ThreadPublicSchema),
});
export type ListThreadsResponse = z.infer<typeof ListThreadsResponseSchema>;

// --- Pins ---

export const PinnedMessagePublicSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  authorId: z.string(),
  authorUsername: z.string(),
  content: z.string(),
  pinnedAt: z.string(),
  pinnedById: z.string().nullable(),
  createdAt: z.string(),
});
export type PinnedMessagePublic = z.infer<typeof PinnedMessagePublicSchema>;

export const ListPinsResponseSchema = z.object({
  pins: z.array(PinnedMessagePublicSchema),
});
export type ListPinsResponse = z.infer<typeof ListPinsResponseSchema>;

// --- Link Previews ---

export const LinkPreviewSchema = z.object({
  url: z.string().url(),
  title: z.string().nullable(),
  description: z.string().nullable(),
  siteName: z.string().nullable(),
});
export type LinkPreview = z.infer<typeof LinkPreviewSchema>;
