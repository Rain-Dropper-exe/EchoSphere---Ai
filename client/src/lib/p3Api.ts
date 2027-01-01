// client/src/lib/p3Api.ts
// Typed REST API client for P3 DM settings (mute/hide/rename) and group DM member management.

import type {
  AddDmMemberRequest,
  DmSettingsUpdateRequest,
  TransferDmOwnerRequest,
} from '@echosphere/shared';
import { apiFetch, parseErrorResponse } from './api';

export async function updateDmSettingsApi(
  channelId: string,
  payload: DmSettingsUpdateRequest,
): Promise<void> {
  const response = await apiFetch(`/api/v1/dms/${encodeURIComponent(channelId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function addDmMemberApi(
  channelId: string,
  payload: AddDmMemberRequest,
): Promise<void> {
  const response = await apiFetch(`/api/v1/dms/${encodeURIComponent(channelId)}/members`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 201 && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function removeDmMemberApi(channelId: string, userId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/dms/${encodeURIComponent(channelId)}/members/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function transferDmOwnerApi(
  channelId: string,
  payload: TransferDmOwnerRequest,
): Promise<void> {
  const response = await apiFetch(`/api/v1/dms/${encodeURIComponent(channelId)}/owner`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}
