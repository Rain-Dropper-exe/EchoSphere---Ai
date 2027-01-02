// P2 account & profile service: profile customization, email verification/change,
// password change (revoking other sessions), password reset, active session management,
// account deletion, privacy/notification preferences, and TOTP 2FA with recovery codes.

import crypto from 'node:crypto';
import {
  APP_NAME,
  type ListSessionsResponse,
  type PresencePref,
  type ProfileUpdateRequest,
  type PublicProfileCard,
  type TwoFactorEnableResponse,
  type TwoFactorSetupResponse,
  type UpdatePreferencesRequest,
  type UserPreferences,
  type UserProfile,
} from '@echosphere/shared';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { env } from '../../lib/env.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import { createId } from '../../lib/id.js';
import { sendMail } from '../../lib/mailer.js';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';
import { redisKeys } from '../../lib/redisKeys.js';
import { hashTokenSecret } from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';
import { revokeAllUserSessions } from '../auth/auth.service.js';

const BCRYPT_SALT_ROUNDS = 10;
const EMAIL_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const CHALLENGE_TTL_SECONDS = 5 * 60; // 5 minutes
const RECOVERY_CODE_COUNT = 8;

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;

export function generateOpaqueToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(24).toString('base64url');
  return { raw, hash: hashTokenSecret(raw) };
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
    codes.push(`${partA}-${partB}`);
  }
  return codes;
}

export function isValidTotpCode(secret: string, code: string): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  return authenticator.check(normalized, secret);
}

export async function getOwnProfile(userId: string): Promise<UserProfile> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    bio: user.bio,
    pronouns: user.pronouns,
    accentColor: user.accentColor,
    customStatusEmoji: user.customStatusEmoji,
    customStatusText: user.customStatusText,
    customStatusExpiresAt: user.customStatusExpiresAt
      ? user.customStatusExpiresAt.toISOString()
      : null,
    presencePref: (user.presencePref as PresencePref) ?? 'online',
    emailVerified: user.emailVerifiedAt !== null,
    totpEnabled: user.totpEnabled,
    isBot: user.isBot,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function updateOwnProfile(
  userId: string,
  input: ProfileUpdateRequest,
): Promise<UserProfile> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(input.pronouns !== undefined ? { pronouns: input.pronouns } : {}),
      ...(input.accentColor !== undefined ? { accentColor: input.accentColor } : {}),
      ...(input.customStatusEmoji !== undefined
        ? { customStatusEmoji: input.customStatusEmoji }
        : {}),
      ...(input.customStatusText !== undefined
        ? { customStatusText: input.customStatusText }
        : {}),
      ...(input.customStatusExpiresAt !== undefined
        ? {
            customStatusExpiresAt: input.customStatusExpiresAt
              ? new Date(input.customStatusExpiresAt)
              : null,
          }
        : {}),
      ...(input.presencePref !== undefined ? { presencePref: input.presencePref } : {}),
    },
  });
  return getOwnProfile(userId);
}

export async function getPublicProfileCard(
  viewerId: string,
  targetUserId: string,
): Promise<PublicProfileCard> {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');

  const [viewerMemberships, targetMemberships] = await Promise.all([
    prisma.serverMember.findMany({
      where: { userId: viewerId },
      include: { server: { select: { id: true, name: true } } },
    }),
    prisma.serverMember.findMany({
      where: { userId: targetUserId },
      select: { serverId: true },
    }),
  ]);
  const targetSet = new Set(targetMemberships.map((m) => m.serverId));
  const mutualSpaces = viewerMemberships
    .filter((m) => targetSet.has(m.serverId))
    .map((m) => ({ id: m.server.id, name: m.server.name }));

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    pronouns: user.pronouns,
    accentColor: user.accentColor,
    customStatusEmoji: user.customStatusEmoji,
    customStatusText: user.customStatusText,
    isBot: user.isBot,
    createdAt: user.createdAt.toISOString(),
    mutualSpaces,
  };
}

export async function requestEmailChange(
  userId: string,
  newEmail: string,
  password: string,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Password is required');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Incorrect password');
  }

  const { raw, hash } = generateOpaqueToken();
  await prisma.emailToken.create({
    data: {
      id: createId(),
      userId,
      purpose: 'change_email',
      tokenHash: hash,
      newEmail,
      expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
    },
  });

  const verifyUrl = `${env.CLIENT_ORIGIN}/settings/account?verifyToken=${raw}`;
  await sendMail({
    to: newEmail,
    subject: `Verify your new email on ${APP_NAME}`,
    text: `Click to verify your email change: ${verifyUrl}`,
  });
}

export async function verifyEmailToken(rawToken: string): Promise<void> {
  const tokenHash = hashTokenSecret(rawToken);
  const record = await prisma.emailToken.findUnique({ where: { tokenHash } });
  if (
    !record ||
    record.usedAt !== null ||
    record.expiresAt.getTime() < Date.now() ||
    (record.purpose !== 'verify_email' && record.purpose !== 'change_email')
  ) {
    throw new AppError(HTTP_BAD_REQUEST, 'INVALID_OR_EXPIRED_TOKEN', 'Verification token is invalid or expired');
  }

  await prisma.$transaction([
    prisma.emailToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.user.update({
      where: { id: record.userId },
      data: {
        emailVerifiedAt: new Date(),
        ...(record.purpose === 'change_email' && record.newEmail
          ? { email: record.newEmail }
          : {}),
      },
    }),
  ]);
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Current password is required');
  }
  const ok = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!ok) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const newHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } });

  // Revoke all active refresh sessions so stolen tokens cannot survive a password change.
  await revokeAllUserSessions(userId);
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email } });
  // Always succeed silently so callers cannot enumerate valid email addresses.
  if (!user) return;

  const { raw, hash } = generateOpaqueToken();
  await prisma.emailToken.create({
    data: {
      id: createId(),
      userId: user.id,
      purpose: 'reset_password',
      tokenHash: hash,
      expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL_MS),
    },
  });

  const resetUrl = `${env.CLIENT_ORIGIN}/login?resetToken=${raw}`;
  await sendMail({
    to: email,
    subject: `Reset your ${APP_NAME} password`,
    text: `Use this link within 1 hour to reset your password: ${resetUrl}`,
  });
}

export async function resetPasswordWithToken(rawToken: string, newPassword: string): Promise<void> {
  const tokenHash = hashTokenSecret(rawToken);
  const record = await prisma.emailToken.findUnique({ where: { tokenHash } });
  if (
    !record ||
    record.purpose !== 'reset_password' ||
    record.usedAt !== null ||
    record.expiresAt.getTime() < Date.now()
  ) {
    throw new AppError(HTTP_BAD_REQUEST, 'INVALID_OR_EXPIRED_TOKEN', 'Reset token is invalid or expired');
  }

  const newHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  await prisma.$transaction([
    prisma.emailToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash: newHash } }),
    prisma.userSession.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  await revokeAllUserSessions(record.userId);
}

export async function listSessions(userId: string): Promise<ListSessionsResponse> {
  const rows = await prisma.userSession.findMany({
    where: { userId, revokedAt: null },
    orderBy: { lastUsedAt: 'desc' },
  });
  return {
    sessions: rows.map((s) => ({
      id: s.id,
      device: s.device,
      ip: s.ip,
      lastUsedAt: s.lastUsedAt.toISOString(),
      createdAt: s.createdAt.toISOString(),
      current: false,
    })),
  };
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  const session = await prisma.userSession.findFirst({
    where: { id: sessionId, userId, revokedAt: null },
  });
  if (!session) {
    throw new AppError(HTTP_NOT_FOUND, 'SESSION_NOT_FOUND', 'Session not found');
  }
  await prisma.userSession.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
  await redis.del(redisKeys.refreshToken(userId, session.tokenId));
  await redis.srem(redisKeys.refreshUserSet(userId), session.tokenId);
}

export async function revokeOtherSessions(userId: string): Promise<void> {
  await revokeAllUserSessions(userId);
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function deleteAccount(userId: string, password?: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');

  if (user.passwordHash) {
    if (!password || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Password confirmation failed');
    }
  }

  await revokeAllUserSessions(userId);
  await prisma.user.delete({ where: { id: userId } });
}

export async function getPreferences(userId: string): Promise<UserPreferences> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');
  return {
    allowDmsFromNonFriends: user.allowDmsFromNonFriends,
    showActivityStatus: user.showActivityStatus,
    desktopNotifications: user.desktopNotifications,
    soundNotifications: user.soundNotifications,
    mentionEmailNotifications: user.mentionEmailNotifications,
    whoCanDm: user.whoCanDm as UserPreferences['whoCanDm'],
    whoCanFriend: user.whoCanFriend as UserPreferences['whoCanFriend'],
  };
}

export async function updatePreferences(
  userId: string,
  input: UpdatePreferencesRequest,
): Promise<UserPreferences> {
  await prisma.user.update({ where: { id: userId }, data: input });
  return getPreferences(userId);
}

// --- TOTP 2FA ---

export async function setupTwoFactor(userId: string): Promise<TwoFactorSetupResponse> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');

  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(user.email, APP_NAME, secret);
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

  await prisma.user.update({
    where: { id: userId },
    data: { totpSecret: encryptSecret(secret), totpEnabled: false },
  });

  return { secret, otpauthUrl, qrCodeDataUrl };
}

export async function enableTwoFactor(
  userId: string,
  code: string,
): Promise<TwoFactorEnableResponse> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.totpSecret) {
    throw new AppError(HTTP_BAD_REQUEST, 'TWO_FACTOR_NOT_SETUP', 'Call 2FA setup first');
  }
  const secret = decryptSecret(user.totpSecret);
  if (!isValidTotpCode(secret, code)) {
    throw new AppError(HTTP_BAD_REQUEST, 'INVALID_2FA_CODE', 'Invalid authenticator code');
  }

  const recoveryCodes = generateRecoveryCodes();
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { totpEnabled: true } }),
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    prisma.recoveryCode.createMany({
      data: recoveryCodes.map((raw) => ({
        id: createId(),
        userId,
        codeHash: hashTokenSecret(raw),
      })),
    }),
  ]);

  return { enabled: true, recoveryCodes };
}

export async function disableTwoFactor(
  userId: string,
  input: { password?: string; code?: string },
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found');

  const passwordOk =
    Boolean(input.password && user.passwordHash) &&
    (await bcrypt.compare(input.password!, user.passwordHash!));
  const codeOk = Boolean(
    input.code && user.totpSecret && isValidTotpCode(decryptSecret(user.totpSecret), input.code),
  );

  if (!passwordOk && !codeOk) {
    throw new AppError(
      HTTP_UNAUTHORIZED,
      'INVALID_CREDENTIALS',
      'Provide a valid password or 2FA code to disable two-factor authentication',
    );
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { totpEnabled: false, totpSecret: null } }),
    prisma.recoveryCode.deleteMany({ where: { userId } }),
  ]);
}

export async function createTwoFactorChallenge(userId: string): Promise<string> {
  const challengeToken = crypto.randomBytes(24).toString('base64url');
  await redis.set(
    redisKeys.twoFactorChallenge(challengeToken),
    userId,
    'EX',
    CHALLENGE_TTL_SECONDS,
  );
  return challengeToken;
}

export async function verifyTwoFactorChallenge(
  challengeToken: string,
  code: string,
): Promise<string> {
  const key = redisKeys.twoFactorChallenge(challengeToken);
  const userId = await redis.get(key);
  if (!userId) {
    throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_2FA_CHALLENGE', '2FA challenge expired or invalid');
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.totpEnabled || !user.totpSecret) {
    throw new AppError(HTTP_UNAUTHORIZED, 'TWO_FACTOR_ERROR', '2FA is not enabled for this user');
  }

  const secret = decryptSecret(user.totpSecret);
  if (isValidTotpCode(secret, code)) {
    await redis.del(key);
    return userId;
  }

  // Fallback: check one-time recovery codes (SHA-256 hashed)
  const normalized = code.trim().toUpperCase();
  const codeHash = hashTokenSecret(normalized);
  const recovery = await prisma.recoveryCode.findFirst({
    where: { userId, codeHash, usedAt: null },
  });
  if (recovery) {
    await prisma.recoveryCode.update({ where: { id: recovery.id }, data: { usedAt: new Date() } });
    await redis.del(key);
    return userId;
  }

  throw new AppError(HTTP_UNAUTHORIZED, 'INVALID_2FA_CODE', 'Invalid 2FA or recovery code');
}
