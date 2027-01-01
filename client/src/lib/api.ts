// client/src/lib/api.ts
// Centralized HTTP client wrapping the browser fetch API for all /api/v1 requests.
// Attaches the in-memory Bearer token, sends cookies on auth routes, validates responses with
// @echosphere/shared Zod schemas, and performs single-flight 401 refresh-and-retry.

import {
  AuthResponseSchema,
  ErrorResponseSchema,
  LoginResultSchema,
  MeResponseSchema,
  OAuthProvidersSchema,
  type AuthResponse,
  type LoginRequest,
  type LoginResult,
  type MeResponse,
  type OAuthProviders,
  type RegisterRequest,
} from '@echosphere/shared';
import { useAuthStore } from '../stores/authStore';

// Empty string in dev lets Vite's proxy forward /api, /health, and /ready as same-origin requests.
export const API_BASE_URL = import.meta.env.VITE_API_URL ?? '';

// Custom error class so UI components can display the server's { error: { code, message } } cleanly.
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function parseErrorResponse(response: Response): Promise<ApiError> {
  try {
    const json: unknown = await response.json();
    const parsed = ErrorResponseSchema.safeParse(json);
    if (parsed.success) {
      return new ApiError(response.status, parsed.data.error.code, parsed.data.error.message);
    }
  } catch {
    // Response body was empty or non-JSON; fall through to generic HTTP error.
  }
  return new ApiError(response.status, 'HTTP_ERROR', `Request failed with status ${response.status}`);
}

// Single-flight promise for POST /api/v1/auth/refresh.
// Why this matters: refresh tokens rotate on every use, and reusing an old token triggers
// reuse detection that revokes ALL sessions. If three API calls return 401 at the same time,
// they MUST share this single refresh request instead of firing three competing refreshes.
let refreshInFlight: Promise<string | null> | null = null;

export async function silentRefresh(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        // credentials: 'include' tells fetch to send and accept the HttpOnly refresh_token cookie.
        credentials: 'include',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        useAuthStore.getState().clearSession();
        return null;
      }

      const json: unknown = await response.json();
      const parsed = AuthResponseSchema.safeParse(json);
      if (!parsed.success) {
        useAuthStore.getState().clearSession();
        return null;
      }

      useAuthStore.getState().setSession(parsed.data.accessToken, parsed.data.user);
      return parsed.data.accessToken;
    } catch {
      // Network error or server unreachable — treat as unauthenticated for this session.
      useAuthStore.getState().clearSession();
      return null;
    } finally {
      // Clear the shared promise so future 401s after token expiry can trigger a fresh refresh.
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

interface ApiFetchOptions extends RequestInit {
  // Set false for auth endpoints where a 401 means "wrong credentials", not "expired token".
  retryOnAuthError?: boolean;
}

export async function apiFetch(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const { retryOnAuthError = true, headers: inputHeaders, ...rest } = options;

  const makeRequest = (token: string | null) => {
    const headers = new Headers(inputHeaders);
    if (rest.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers,
      credentials: 'include',
    });
  };

  const currentToken = useAuthStore.getState().accessToken;
  const response = await makeRequest(currentToken);

  if (response.status !== 401 || !retryOnAuthError) {
    return response;
  }

  // Access token may have expired — attempt one single-flight silent refresh and retry once.
  const nextToken = await silentRefresh();
  if (!nextToken) {
    return response;
  }

  return makeRequest(nextToken);
}

export async function registerApi(payload: RegisterRequest): Promise<AuthResponse> {
  const response = await apiFetch('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
    retryOnAuthError: false,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = AuthResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'Server returned an unexpected auth payload.');
  }

  return parsed.data;
}

export async function loginApi(payload: LoginRequest): Promise<LoginResult> {
  const response = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
    retryOnAuthError: false,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = LoginResultSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'Server returned an unexpected auth payload.');
  }

  return parsed.data;
}

export async function logoutApi(): Promise<void> {
  const response = await apiFetch('/api/v1/auth/logout', {
    method: 'POST',
    retryOnAuthError: false,
  });

  // Always clear local in-memory state even if the server already invalidated the cookie.
  useAuthStore.getState().clearSession();

  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function getMeApi(): Promise<MeResponse> {
  const response = await apiFetch('/api/v1/users/me', {
    method: 'GET',
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = MeResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'Server returned an unexpected user payload.');
  }

  return parsed.data;
}

export async function getOAuthProvidersApi(): Promise<OAuthProviders> {
  const response = await apiFetch('/api/v1/auth/providers', {
    method: 'GET',
    retryOnAuthError: false,
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const json: unknown = await response.json();
  const parsed = OAuthProvidersSchema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', 'Server returned an unexpected providers payload.');
  }

  return parsed.data;
}

export function getOAuthStartUrl(provider: 'google' | 'github'): string {
  return `${API_BASE_URL}/api/v1/auth/${provider}`;
}
