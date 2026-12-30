// Access token (JWT) and refresh token (opaque random + SHA-256 hash) helpers.
// Access tokens are short-lived (15m) and kept in memory by the client.
// Refresh tokens are long-lived (7d), sent only in an HttpOnly cookie, and stored hashed in Redis.

import crypto from 'node:crypto';
import type { CookieOptions, Response } from 'express';
// jsonwebtoken signs and verifies compact JWTs (Header.Payload.Signature).
// Using HS256 (symmetric HMAC-SHA256) is simple and fast for a single monolith API.
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from './env.js';

export const REFRESH_COOKIE_NAME = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const REFRESH_TOKEN_TTL_MS = REFRESH_TOKEN_TTL_SECONDS * 1000;
const REFRESH_SECRET_BYTES = 32; // 256 bits of cryptographic entropy

export interface AccessTokenPayload {
  sub: string;
  username: string;
  email: string;
}

export interface ParsedRefreshToken {
  userId: string;
  tokenId: string;
  secret: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
  });
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.username !== 'string' ||
    typeof decoded.email !== 'string'
  ) {
    throw new Error('Invalid access token payload');
  }
  return {
    sub: decoded.sub,
    username: decoded.username,
    email: decoded.email,
  };
}

// Refresh token format: "<userId>.<tokenId>.<base64urlSecret>".
// Embedding userId + tokenId lets us look up the exact Redis key in O(1) without
// scanning Redis, while only the SHA-256 hash of `secret` is ever stored server-side.
export function generateRefreshToken(userId: string, tokenId: string): {
  raw: string;
  secretHash: string;
} {
  const secret = crypto.randomBytes(REFRESH_SECRET_BYTES).toString('base64url');
  return {
    raw: `${userId}.${tokenId}.${secret}`,
    secretHash: hashTokenSecret(secret),
  };
}

export function parseRefreshToken(raw: string): ParsedRefreshToken | null {
  const parts = raw.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [userId, tokenId, secret] = parts;
  if (!userId || !tokenId || !secret) {
    return null;
  }
  return { userId, tokenId, secret };
}

export function hashTokenSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

// timingSafeEqual prevents timing side-channel attacks when comparing secret hashes.
export function hashesEqual(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(actualHex, 'hex');
  if (expected.length !== actual.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, actual);
}

function getRefreshCookieOptions(): CookieOptions {
  return {
    // HttpOnly blocks document.cookie access so XSS cannot steal the refresh token.
    httpOnly: true,
    // SameSite=Lax sends cookies on same-site requests and top-level OAuth redirects
    // while blocking cross-site POST CSRF attacks.
    sameSite: 'lax',
    // Only require HTTPS in production so local http://localhost dev works seamlessly.
    secure: env.NODE_ENV === 'production',
    // Restrict cookie scope so the browser only sends it to /api/v1/auth endpoints.
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_MS,
  };
}

export function setRefreshCookie(res: Response, rawToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, getRefreshCookieOptions());
}

export function clearRefreshCookie(res: Response): void {
  const { maxAge: _maxAge, ...clearOptions } = getRefreshCookieOptions();
  res.clearCookie(REFRESH_COOKIE_NAME, clearOptions);
}
