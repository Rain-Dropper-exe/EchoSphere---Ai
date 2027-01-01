// Automated Vitest tests for P2: profile validation, recovery codes, TOTP 2FA verification,
// opaque email/reset token hashing, and session/account edge cases.

import {
  ChangePasswordRequestSchema,
  ProfileUpdateRequestSchema,
  ResetPasswordRequestSchema,
} from '@echosphere/shared';
import { authenticator } from 'otplib';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../lib/redis.js', () => ({
  redis: { ping: async () => 'PONG', on: () => undefined, get: async () => null, set: async () => 'OK', del: async () => 1 },
}));

describe('P2 Profiles, Account, Preferences & TOTP 2FA', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
  });

  it('validates profile fields (bio <= 190, hex accentColor, presencePref)', () => {
    const ok = ProfileUpdateRequestSchema.safeParse({
      displayName: 'Alex Mercer',
      bio: 'Building real-time spaces.',
      pronouns: 'they/them',
      accentColor: '#F5A524',
      customStatusEmoji: '☕',
      customStatusText: 'Shipping P2',
      presencePref: 'dnd',
    });
    expect(ok.success).toBe(true);

    expect(ProfileUpdateRequestSchema.safeParse({ bio: 'a'.repeat(191) }).success).toBe(false);
    expect(ProfileUpdateRequestSchema.safeParse({ accentColor: 'amber' }).success).toBe(false);
    expect(ProfileUpdateRequestSchema.safeParse({ presencePref: 'away' }).success).toBe(false);
  });

  it('generates and verifies RFC 6238 TOTP codes and rejects invalid codes', async () => {
    const { isValidTotpCode, generateRecoveryCodes } = await import(
      '../modules/account/account.service.js'
    );

    const secret = authenticator.generateSecret();
    const validCode = authenticator.generate(secret);
    expect(isValidTotpCode(secret, validCode)).toBe(true);
    expect(isValidTotpCode(secret, '000000')).toBe(false);
    expect(isValidTotpCode(secret, 'abc')).toBe(false);

    const codes = generateRecoveryCodes(8);
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    expect(codes[0]).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
  });

  it('hashes opaque email/reset tokens before storage', async () => {
    const { generateOpaqueToken } = await import('../modules/account/account.service.js');
    const tok = generateOpaqueToken();
    expect(tok.raw.length).toBeGreaterThanOrEqual(20);
    expect(tok.hash).not.toBe(tok.raw);
    expect(tok.hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('validates password change and reset payloads', () => {
    expect(
      ChangePasswordRequestSchema.safeParse({
        currentPassword: 'old-password',
        newPassword: 'short',
      }).success,
    ).toBe(false);

    expect(
      ChangePasswordRequestSchema.safeParse({
        currentPassword: 'old-password',
        newPassword: 'a-very-strong-password',
      }).success,
    ).toBe(true);

    expect(
      ResetPasswordRequestSchema.safeParse({
        token: 'short',
        newPassword: 'a-very-strong-password',
      }).success,
    ).toBe(false);
  });
});
