// client/src/lib/workspaceApi.ts
// Typed REST API client for V3 workspace resources: servers, members, channels, messages, and invites.
// Reuses apiFetch (Bearer auth + single-flight 401 refresh) and validates every JSON response with Zod.

import {
  ChannelResponseSchema,
  CreateServerResponseSchema,
  InviteResponseSchema,
  JoinInviteResponseSchema,
  ListChannelsResponseSchema,
  ListInvitesResponseSchema,
  ListMembersResponseSchema,
  ListMessagesResponseSchema,
  ListServersResponseSchema,
  MESSAGE_PAGE_DEFAULT_LIMIT,
  MessageResponseSchema,
  ServerDetailSchema,
  type ChannelPublic,
  type CreateChannelRequest,
  type CreateInviteRequest,
  type CreateServerRequest,
  type EditMessageRequest,
  type InvitePublic,
  type ListMessagesResponse,
  type MessagePublic,
  type RenameChannelRequest,
  type SendMessageRequest,
  type ServerDetail,
  type ServerMemberPublic,
  type ServerSummary,
} from '@echosphere/shared';
import { ApiError, apiFetch, parseErrorResponse } from './api';

async function parseJsonOrThrow<T>(
  response: Response,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
  errorLabel: string,
): Promise<T> {
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const json: unknown = await response.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', `Server returned an unexpected ${errorLabel} payload.`);
  }
  return parsed.data;
}

// --- Servers ---

export async function listServersApi(): Promise<ServerSummary[]> {
  const response = await apiFetch('/api/v1/servers');
  const data = await parseJsonOrThrow(response, ListServersResponseSchema, 'servers');
  return data.servers;
}

export async function createServerApi(payload: CreateServerRequest): Promise<ServerDetail> {
  const response = await apiFetch('/api/v1/servers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(response, CreateServerResponseSchema, 'server');
  return data.server;
}

export async function getServerApi(serverId: string): Promise<ServerDetail> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}`);
  return parseJsonOrThrow(response, ServerDetailSchema, 'server detail');
}

export async function deleteServerApi(serverId: string): Promise<void> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Members ---

export async function listMembersApi(serverId: string): Promise<ServerMemberPublic[]> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/members`);
  const data = await parseJsonOrThrow(response, ListMembersResponseSchema, 'members');
  return data.members;
}

export async function leaveServerApi(serverId: string): Promise<void> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/leave`, {
    method: 'POST',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function kickMemberApi(serverId: string, userId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function changeMemberRoleApi(
  serverId: string,
  userId: string,
  role: 'ADMIN' | 'MEMBER',
): Promise<void> {
  const response = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/members/${encodeURIComponent(userId)}/role`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Channels ---

export async function listChannelsApi(serverId: string): Promise<ChannelPublic[]> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/channels`);
  const data = await parseJsonOrThrow(response, ListChannelsResponseSchema, 'channels');
  return data.channels;
}

export async function createChannelApi(
  serverId: string,
  payload: CreateChannelRequest,
): Promise<ChannelPublic> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/channels`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(response, ChannelResponseSchema, 'channel');
  return data.channel;
}

export async function renameChannelApi(
  channelId: string,
  payload: RenameChannelRequest,
): Promise<ChannelPublic> {
  const response = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(response, ChannelResponseSchema, 'channel');
  return data.channel;
}

export async function deleteChannelApi(channelId: string): Promise<void> {
  const response = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Messages ---

export async function listMessagesApi(
  channelId: string,
  options: { before?: string; limit?: number } = {},
): Promise<ListMessagesResponse> {
  const params = new URLSearchParams();
  params.set('limit', String(options.limit ?? MESSAGE_PAGE_DEFAULT_LIMIT));
  if (options.before) {
    params.set('before', options.before);
  }
  const response = await apiFetch(
    `/api/v1/channels/${encodeURIComponent(channelId)}/messages?${params.toString()}`,
  );
  return parseJsonOrThrow(response, ListMessagesResponseSchema, 'messages');
}

export async function sendMessageApi(
  channelId: string,
  payload: SendMessageRequest,
): Promise<MessagePublic> {
  const response = await apiFetch(`/api/v1/channels/${encodeURIComponent(channelId)}/messages`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(response, MessageResponseSchema, 'message');
  return data.message;
}

export async function editMessageApi(
  messageId: string,
  payload: EditMessageRequest,
): Promise<MessagePublic> {
  const response = await apiFetch(`/api/v1/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(response, MessageResponseSchema, 'message');
  return data.message;
}

export async function deleteMessageApi(messageId: string): Promise<void> {
  const response = await apiFetch(`/api/v1/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Invites ---

export async function listInvitesApi(serverId: string): Promise<InvitePublic[]> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/invites`);
  const data = await parseJsonOrThrow(response, ListInvitesResponseSchema, 'invites');
  return data.invites;
}

export async function createInviteApi(
  serverId: string,
  payload: CreateInviteRequest = {},
): Promise<InvitePublic> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/invites`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(response, InviteResponseSchema, 'invite');
  return data.invite;
}

export async function revokeInviteApi(serverId: string, inviteId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/invites/${encodeURIComponent(inviteId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function joinInviteApi(code: string): Promise<ServerSummary> {
  const response = await apiFetch(`/api/v1/invites/${encodeURIComponent(code.trim())}/join`, {
    method: 'POST',
  });
  const data = await parseJsonOrThrow(response, JoinInviteResponseSchema, 'invite join');
  return data.server;
}
