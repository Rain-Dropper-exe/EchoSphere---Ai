// client/src/lib/p2Api.ts
// Typed REST API client for P2 profiles, account security, sessions, preferences, and TOTP 2FA.

import {
  AuthResponseSchema,
  ListSessionsResponseSchema,
  PublicProfileCardSchema,
  TwoFactorEnableResponseSchema,
  TwoFactorSetupResponseSchema,
  UserPreferencesSchema,
  UserProfileSchema,
  type AuthResponse,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type DeleteAccountRequest,
  type ProfileUpdateRequest,
  type PublicProfileCard,
  type SessionPublic,
  type TwoFactorDisableRequest,
  type TwoFactorEnableResponse,
  type TwoFactorSetupResponse,
  type UpdatePreferencesRequest,
  type UserPreferences,
  type UserProfile,
  type VerifyTwoFactorLoginRequest,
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

// --- Profile ---

export async function getMyProfileApi(): Promise<UserProfile> {
  const response = await apiFetch('/api/v1/account/profile');
  return parseOrThrow(response, UserProfileSchema, 'profile');
}

export async function updateMyProfileApi(payload: ProfileUpdateRequest): Promise<UserProfile> {
  const response = await apiFetch('/api/v1/account/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseOrThrow(response, UserProfileSchema, 'profile update');
}

export async function getPublicProfileApi(userId: string): Promise<PublicProfileCard> {
  const response = await apiFetch(`/api/v1/users/${encodeURIComponent(userId)}/profile`);
  return parseOrThrow(response, PublicProfileCardSchema, 'public profile');
}

// --- Account email & password ---

export async function changeEmailApi(payload: ChangeEmailRequest): Promise<void> {
  const response = await apiFetch('/api/v1/account/email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function changePasswordApi(payload: ChangePasswordRequest): Promise<void> {
  const response = await apiFetch('/api/v1/account/password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function deleteAccountApi(payload: DeleteAccountRequest): Promise<void> {
  const response = await apiFetch('/api/v1/account', {
    method: 'DELETE',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Sessions ---

export async function listSessionsApi(): Promise<SessionPublic[]> {
  const response = await apiFetch('/api/v1/account/sessions');
  const data = await parseOrThrow(response, ListSessionsResponseSchema, 'sessions');
  return data.sessions;
}

export async function revokeSessionApi(sessionId: string): Promise<void> {
  const response = await apiFetch(`/api/v1/account/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function revokeOtherSessionsApi(): Promise<void> {
  const response = await apiFetch('/api/v1/account/sessions/revoke-others', {
    method: 'POST',
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Preferences ---

export async function getPreferencesApi(): Promise<UserPreferences> {
  const response = await apiFetch('/api/v1/account/preferences');
  return parseOrThrow(response, UserPreferencesSchema, 'preferences');
}

export async function updatePreferencesApi(
  payload: UpdatePreferencesRequest,
): Promise<UserPreferences> {
  const response = await apiFetch('/api/v1/account/preferences', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return parseOrThrow(response, UserPreferencesSchema, 'preferences update');
}

// --- TOTP 2FA ---

export async function setupTwoFactorApi(): Promise<TwoFactorSetupResponse> {
  const response = await apiFetch('/api/v1/account/2fa/setup', { method: 'POST' });
  return parseOrThrow(response, TwoFactorSetupResponseSchema, '2FA setup');
}

export async function enableTwoFactorApi(code: string): Promise<TwoFactorEnableResponse> {
  const response = await apiFetch('/api/v1/account/2fa/enable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return parseOrThrow(response, TwoFactorEnableResponseSchema, '2FA enable');
}

export async function disableTwoFactorApi(payload: TwoFactorDisableRequest): Promise<void> {
  const response = await apiFetch('/api/v1/account/2fa/disable', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function verifyTwoFactorLoginApi(
  payload: VerifyTwoFactorLoginRequest,
): Promise<AuthResponse> {
  const response = await apiFetch('/api/v1/auth/2fa/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
    retryOnAuthError: false,
  });
  return parseOrThrow(response, AuthResponseSchema, '2FA login verification');
}
