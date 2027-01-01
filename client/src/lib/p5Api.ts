// client/src/lib/p5Api.ts
// Typed REST API client for P5 pinned messages, threads, and SSRF-safe link previews.

import {
  LinkPreviewSchema,
  ListPinsResponseSchema,
  ListThreadsResponseSchema,
  type CreateThreadRequest,
  type LinkPreview,
  type PinnedMessagePublic,
  type ThreadPublic,
} from '@echosphere/shared';
import { apiFetch, parseErrorResponse } from './api';

export async function listPinsApi(channelId: string): Promise<PinnedMessagePublic[]> {
  const res = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}/pins`);
  if (!res.ok) throw await parseErrorResponse(res);
  const parsed = ListPinsResponseSchema.safeParse(await res.json());
  return parsed.success ? parsed.data.pins : [];
}

export async function pinMessageApi(channelId: string, messageId: string): Promise<void> {
  const res = await apiFetch(
    `/api/v1/channels/${encodeURIComponent(channelId)}/pins/${encodeURIComponent(messageId)}`,
    { method: 'POST' },
  );
  if (!res.ok && res.status !== 201 && res.status !== 204) throw await parseErrorResponse(res);
}

export async function unpinMessageApi(channelId: string, messageId: string): Promise<void> {
  const res = await apiFetch(
    `/api/v1/channels/${encodeURIComponent(channelId)}/pins/${encodeURIComponent(messageId)}`,
    { method: 'DELETE' },
  );
  if (!res.ok && res.status !== 204) throw await parseErrorResponse(res);
}

export async function listThreadsApi(channelId: string): Promise<ThreadPublic[]> {
  const res = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}/threads`);
  if (!res.ok) throw await parseErrorResponse(res);
  const parsed = ListThreadsResponseSchema.safeParse(await res.json());
  return parsed.success ? parsed.data.threads : [];
}

export async function createThreadApi(
  channelId: string,
  payload: CreateThreadRequest,
): Promise<ThreadPublic> {
  const res = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}/threads`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  const data = (await res.json()) as { thread: ThreadPublic };
  return data.thread;
}

export async function archiveThreadApi(threadId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/threads/${encodeURIComponent(threadId)}/archive`, {
    method: 'POST',
  });
  if (!res.ok && res.status !== 204) throw await parseErrorResponse(res);
}

export async function followThreadApi(threadId: string): Promise<void> {
  const res = await apiFetch(`/api/v1/threads/${encodeURIComponent(threadId)}/follow`, {
    method: 'POST',
  });
  if (!res.ok && res.status !== 204) throw await parseErrorResponse(res);
}

export async function getLinkPreviewApi(url: string): Promise<LinkPreview | null> {
  const res = await apiFetch(`/api/v1/link-preview?url=${encodeURIComponent(url)}`);
  if (!res.ok) return null;
  const parsed = LinkPreviewSchema.safeParse(await res.json());
  return parsed.success ? parsed.data : null;
}
