// client/src/lib/v7Api.ts
// Typed REST API wrapper for V7 custom user status and activity updates.

import {
  UserStatusResponseSchema,
  type UpdateStatusRequest,
  type UserStatusResponse,
} from '@echosphere/shared';
import { ApiError, apiFetch, parseErrorResponse } from './api';

export async function updateMyStatusApi(
  payload: UpdateStatusRequest,
): Promise<UserStatusResponse> {
  const response = await apiFetch('/api/v1/users/me/status', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const json: unknown = await response.json();
  const parsed = UserStatusResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'Server returned an unexpected status payload.');
  }
  return parsed.data;
}
