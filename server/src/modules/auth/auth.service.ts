// Core authentication business logic (register, login, refresh rotation, reuse detection, logout, OAuth).
// Keeps all Prisma and Redis interactions out of Express controllers so the auth rules
// are easy to read, audit, and unit-test independently of HTTP.

import type { AuthResponse, LoginRequest, RegisterRequest, UserPublic } from '@echosphere/shared';
// bcryptjs is a pure-JavaScript bcrypt implementation. Chosen over native argon2/bcrypt
// to avoid node-gyp C++ compilation failures in Docker Alpine and Windows environments.
import bcrypt from 'bcryptjs';
import { createId } from '../../lib/id.js';
import { logger } from '../../lib/logger.js';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';
import { redisKeys } from '../../lib/redisKeys.js';
import {
  generateRefreshToken,
  hashesEqual,
  hashTokenSecret,
  parseRefreshToken,
  REFRESH_TOKEN_TTL_SECONDS,
  signAccessToken,
} from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';

const BCRYPT_SALT_ROUNDS = 10;
const HTTP_UNAUTHORIZED = 401;
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;

export interface SessionResult {
  auth: AuthResponse;
  refreshTokenRaw: string;
}

export interface OAuthProfileInput {
  provider: 'google' | 'github';
  providerAccountId: string;
  email: string;
  displayName: string;
}

function toUserPublic(user: {
  id: string;
  email: string;
  username: string;
  createdAt: Date;
}): UserPublic {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    createdAt: user.createdAt.toISOString(),
  };
}

// Creates a new short-lived access token and stores a hashed refresh token in Redis.
async function issueSession(user: {
  id: string;
  email: string;
  username: string;
  createdAt: Date;
}): Promise<SessionResult> {
  const tokenId = createId();
  const { raw: refreshTokenRaw, secretHash } = generateRefreshToken(user.id, tokenId);

  const tokenKey = redisKeys.refreshToken(user.id, tokenId);
  const userSetKey = redisKeys.refreshUserSet(user.id);

  // Store the hashed secret and index its tokenId under the user's session set.
  // Using a pipeline sends all commands in a single network round-trip.
  const pipeline = redis.pipeline();
  pipeline.set(tokenKey, secretHash, 'EX', REFRESH_TOKEN_TTL_SECONDS);
  pipeline.sadd(userSetKey, tokenId);
  pipeline.expire(userSetKey, REFRESH_TOKEN_TTL_SECONDS);
  await pipeline.exec();

  const accessToken = signAccessToken({
    sub: user.id,
    username: user.username,
    email: user.email,
  });

  return {
    auth: {
      accessToken,
      user: toUserPublic(user),
    },
    refreshTokenRaw,
  };
}

// Revokes every active refresh token for a user (called when token reuse is detected).
export async function revokeAllUserSessions(userId: string): Promise<void> {
  const userSetKey = redisKeys.refreshUserSet(userId);
  const tokenIds = await redis.smembers(userSetKey);

  const pipeline = redis.pipeline();
  for (const tokenId of tokenIds) {
    pipeline.del(redisKeys.refreshToken(userId, tokenId));
  }
  pipeline.del(userSetKey);
  await pipeline.exec();
}

export async function registerUser(input: RegisterRequest): Promise<SessionResult> {
  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email: input.email }, { username: input.username }],
    },
    select: { email: true, username: true },
  });

  if (existing) {
    const field = existing.email === input.email ? 'email' : 'username';
    throw new AppError(HTTP_CONFLICT, 'ACCOUNT_EXISTS', `That ${field} is already taken`);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      id: createId(),
      email: input.email,
      username: input.username,
      passwordHash,
    },
    select: {
      id: true,
      email: true,
      username: true,
      createdAt: true,
    },
  });

  return issueSession(user);
}

export async function loginUser(input: LoginRequest): Promise<SessionResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      email: true,
      username: true,
      passwordHash: true,
      createdAt: true,
    },
  });

  // Always return the same generic message so attackers cannot enumerate valid emails.
  if (!user || !user.passwordHash) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const matches = await bcrypt.compare(input.password, user.passwordHash);
  if (!matches) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  return issueSession(user);
}

// Implements refresh token rotation + reuse detection:
// 1. If the tokenId was already consumed (in refresh_used), someone replayed an old token!
//    Immediately revoke ALL active sessions for that user and reject with 401.
// 2. If the tokenId is active, verify its SHA-256 hash matches.
// 3. Move the old tokenId into refresh_used (with 7d TTL), remove it from the active key/set,
//    and issue a brand-new refresh token + access token.
export async function refreshSession(rawToken: string | undefined): Promise<SessionResult> {
  if (!rawToken) {
    throw new AppError(HTTP_UNAUTHORIZED, 'REFRESH_TOKEN_MISSING', 'Refresh token cookie is required');
  }

  const parsed = parseRefreshToken(rawToken);
  if (!parsed) {
    throw new AppError(HTTP_UNAUTHORIZED, 'REFRESH_TOKEN_INVALID', 'Refresh token is invalid');
  }

  const { userId, tokenId, secret } = parsed;
  const activeKey = redisKeys.refreshToken(userId, tokenId);
  const usedKey = redisKeys.refreshTokenUsed(userId, tokenId);
  const userSetKey = redisKeys.refreshUserSet(userId);

  const usedHash = await redis.get(usedKey);
  if (usedHash !== null) {
    logger.warn({ userId, tokenId }, 'Refresh token reuse detected â€” revoking all user sessions');
    await revokeAllUserSessions(userId);
    throw new AppError(
      HTTP_UNAUTHORIZED,
      'REFRESH_TOKEN_REUSED',
      'Refresh token has already been used. All sessions have been revoked.',
    );
  }

  const storedHash = await redis.get(activeKey);
  if (!storedHash) {
    throw new AppError(HTTP_UNAUTHORIZED, 'REFRESH_TOKEN_INVALID', 'Refresh token is invalid or expired');
  }

  const providedHash = hashTokenSecret(secret);
  if (!hashesEqual(storedHash, providedHash)) {
    throw new AppError(HTTP_UNAUTHORIZED, 'REFRESH_TOKEN_INVALID', 'Refresh token is invalid');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      username: true,
      createdAt: true,
    },
  });

  if (!user) {
    await revokeAllUserSessions(userId);
    throw new AppError(HTTP_UNAUTHORIZED, 'USER_NOT_FOUND', 'User account no longer exists');
  }

  // Rotate: mark the old tokenId as consumed before issuing the new tokenId.
  const rotatePipeline = redis.pipeline();
  rotatePipeline.del(activeKey);
  rotatePipeline.srem(userSetKey, tokenId);
  rotatePipeline.set(usedKey, storedHash, 'EX', REFRESH_TOKEN_TTL_SECONDS);
  await rotatePipeline.exec();

  return issueSession(user);
}

// Revokes the single refresh token presented in the cookie and records it as used
// so replaying the logged-out cookie later triggers reuse detection.
export async function logoutSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) {
    return;
  }

  const parsed = parseRefreshToken(rawToken);
  if (!parsed) {
    return;
  }

  const { userId, tokenId, secret } = parsed;
  const activeKey = redisKeys.refreshToken(userId, tokenId);
  const usedKey = redisKeys.refreshTokenUsed(userId, tokenId);
  const userSetKey = redisKeys.refreshUserSet(userId);

  const storedHash = await redis.get(activeKey);
  if (!storedHash) {
    return;
  }

  if (!hashesEqual(storedHash, hashTokenSecret(secret))) {
    return;
  }

  const pipeline = redis.pipeline();
  pipeline.del(activeKey);
  pipeline.srem(userSetKey, tokenId);
  pipeline.set(usedKey, storedHash, 'EX', REFRESH_TOKEN_TTL_SECONDS);
  await pipeline.exec();
}

export async function getUserPublicById(userId: string): Promise<UserPublic> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      username: true,
      createdAt: true,
    },
  });

  if (!user) {
    throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');
  }

  return toUserPublic(user);
}

// Sanitizes a display name from an OAuth provider into a valid username handle.
function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : 'user';
}

// Finds an existing user by OAuth link or verified email, or creates a new user + link.
export async function findOrCreateOAuthUser(profile: OAuthProfileInput): Promise<UserPublic> {
  const existingLink = await prisma.oAuthAccount.findUnique({
    where: {
      provider_providerAccountId: {
        provider: profile.provider,
        providerAccountId: profile.providerAccountId,
      },
    },
    include: {
      user: {
        select: { id: true, email: true, username: true, createdAt: true },
      },
    },
  });

  if (existingLink) {
    return toUserPublic(existingLink.user);
  }

  const normalizedEmail = profile.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, username: true, createdAt: true },
  });

  if (existingUser) {
    await prisma.oAuthAccount.create({
      data: {
        id: createId(),
        provider: profile.provider,
        providerAccountId: profile.providerAccountId,
        userId: existingUser.id,
      },
    });
    return toUserPublic(existingUser);
  }

  const baseUsername = sanitizeUsername(profile.displayName || normalizedEmail.split('@')[0] || 'user');
  let username = baseUsername;
  let attempts = 0;

  while (attempts < 5) {
    const taken = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (!taken) break;
    attempts += 1;
    username = `${baseUsername}_${createId().slice(-4).toLowerCase()}`;
  }

  const created = await prisma.user.create({
    data: {
      id: createId(),
      email: normalizedEmail,
      username,
      passwordHash: null,
      oauthAccounts: {
        create: {
          id: createId(),
          provider: profile.provider,
          providerAccountId: profile.providerAccountId,
        },
      },
    },
    select: { id: true, email: true, username: true, createdAt: true },
  });

  return toUserPublic(created);
}

export async function issueSessionForUser(user: UserPublic): Promise<SessionResult> {
  return issueSession({
    id: user.id,
    email: user.email,
    username: user.username,
    createdAt: new Date(user.createdAt),
  });
}
