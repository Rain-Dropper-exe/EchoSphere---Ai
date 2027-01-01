// client/src/lib/v6Api.ts
// Typed REST API wrappers for V6 social & search features: DMs/GROUP_DMs, friends/block,
// reactions, read state, Tenor GIF proxy, and PostgreSQL full-text search.

import {
  DmChannelResponseSchema,
  GifSearchResponseSchema,
  ListDmsResponseSchema,
  ListFriendsResponseSchema,
  ListReadStatesResponseSchema,
  SearchResponseSchema,
  type CreateDmRequest,
  type DmChannelPublic,
  type GifItem,
  type ListFriendsResponse,
  type ReadStatePublic,
  type SearchResultItem,
} from '@echosphere/shared';
import { ApiError, apiFetch, parseErrorResponse } from './api';

async function parseOrThrow<T>(
  response: Response,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
  label: string,
): Promise<T> {
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const json: unknown = await response.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', `Server returned an unexpected ${label} payload.`);
  }
  return parsed.data;
}

// --- DMs ---

export async function listDmsApi(): Promise<DmChannelPublic[]> {
  const response = await apiFetch('/api/v1/dms');
  const data = await parseOrThrow(response, ListDmsResponseSchema, 'dms');
  return data.dms;
}

export async function createDmApi(payload: CreateDmRequest): Promise<DmChannelPublic> {
  const response = await apiFetch('/api/v1/dms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseOrThrow(response, DmChannelResponseSchema, 'dm create');
  return data.channel;
}

// --- Friends & Block ---

export async function listFriendsApi(): Promise<ListFriendsResponse> {
  const response = await apiFetch('/api/v1/friends');
  return parseOrThrow(response, ListFriendsResponseSchema, 'friends');
}

export async function sendFriendRequestApi(username: string): Promise<void> {
  const response = await apiFetch('/api/v1/friends/requests', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
  if (!response.ok && response.status !== 201 && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function acceptFriendRequestApi(friendshipId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/friends/requests/${encodeURIComponent(friendshipId)}/accept`,
    { method: 'POST' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function declineFriendRequestApi(friendshipId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/friends/requests/${encodeURIComponent(friendshipId)}/decline`,
    { method: 'POST' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function blockUserApi(userId: string): Promise<void> {
  const response = await apiFetch('/api/v1/friends/block', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function removeFriendApi(userId: string): Promise<void> {
  const response = await apiFetch(`/api/v1/friends/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Reactions ---

export async function addReactionApi(messageId: string, emoji: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/messages/${encodeURIComponent(messageId)}/reactions`,
    {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    },
  );
  if (!response.ok && response.status !== 201 && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function removeReactionApi(messageId: string, emoji: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(emoji)}`,
    { method: 'DELETE' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Read State ---

export async function listReadStatesApi(): Promise<ReadStatePublic[]> {
  const response = await apiFetch('/api/v1/read-states');
  const data = await parseOrThrow(response, ListReadStatesResponseSchema, 'read states');
  return data.readStates;
}

export async function markChannelReadApi(
  channelId: string,
  lastReadMessageId: string,
): Promise<void> {
  const response = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}/read`, {
    method: 'PUT',
    body: JSON.stringify({ lastReadMessageId }),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- GIF Proxy ---

export async function searchGifsApi(query: string, limit = 20): Promise<GifItem[]> {
  const params = new URLSearchParams({ q: query, limit: String(limit) });
  const response = await apiFetch(`/api/v1/gifs/search?${params.toString()}`);
  const data = await parseOrThrow(response, GifSearchResponseSchema, 'gifs');
  return data.gifs;
}

// --- Full-text Search ---

export async function searchMessagesApi(params: {
  q: string;
  serverId?: string;
  channelId?: string;
}): Promise<SearchResultItem[]> {
  const qs = new URLSearchParams({ q: params.q });
  if (params.serverId) {
    qs.set('serverId', params.serverId);
  }
  if (params.channelId) {
    qs.set('channelId', params.channelId);
  }
  const response = await apiFetch(`/api/v1/search?${qs.toString()}`);
  const data = await parseOrThrow(response, SearchResponseSchema, 'search');
  return data.results;
}
