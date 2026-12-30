// Shared authentication API contract (Zod schemas and inferred TypeScript types).
// Both server and client import these schemas so request payloads, auth responses,
// and public user fields stay strictly synchronized across the monorepo.

import { z } from 'zod';

// Minimum and maximum lengths kept as named constants so validation rules are
// documented once and reused identically by client forms and server routes.
export const USERNAME_MIN_LENGTH = 2;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

// Public user representation returned to clients. passwordHash is intentionally
// omitted so secret hashes can never accidentally leak over HTTP responses.
export const UserPublicSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  username: z.string(),
  createdAt: z.string(),
});

export type UserPublic = z.infer<typeof UserPublicSchema>;

export const RegisterRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  username: z
    .string()
    .trim()
    .min(USERNAME_MIN_LENGTH, `Username must be at least ${USERNAME_MIN_LENGTH} characters`)
    .max(USERNAME_MAX_LENGTH, `Username must be at most ${USERNAME_MAX_LENGTH} characters`)
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Username may only contain letters, numbers, dots, underscores, and hyphens',
    ),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(PASSWORD_MAX_LENGTH, `Password must be at most ${PASSWORD_MAX_LENGTH} characters`),
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(PASSWORD_MAX_LENGTH),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

// Returned by POST /api/v1/auth/register, /login, and /refresh.
// The refresh token is NOT in JSON — it travels only in an HttpOnly cookie.
export const AuthResponseSchema = z.object({
  accessToken: z.string(),
  user: UserPublicSchema,
});

export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const MeResponseSchema = z.object({
  user: UserPublicSchema,
});

export type MeResponse = z.infer<typeof MeResponseSchema>;

// Returned by GET /api/v1/auth/providers so the client knows which OAuth
// strategies have credentials configured on the server.
export const OAuthProvidersSchema = z.object({
  google: z.boolean(),
  github: z.boolean(),
});

export type OAuthProviders = z.infer<typeof OAuthProvidersSchema>;
