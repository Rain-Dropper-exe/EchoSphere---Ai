// Unit tests for F3 AES-256-GCM secret encryption helpers.

import { beforeAll, describe, expect, it } from 'vitest';

const TEST_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

let encryptSecret: (plaintext: string, keyOverride?: string) => string;
let decryptSecret: (stored: string, keyOverride?: string) => string;
let isEncryptedSecret: (value: string) => boolean;

describe('F3 AES-256-GCM TOTP secret encryption', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
    process.env.TOTP_ENCRYPTION_KEY ??= TEST_KEY;
    const mod = await import('../lib/crypto.js');
    encryptSecret = mod.encryptSecret;
    decryptSecret = mod.decryptSecret;
    isEncryptedSecret = mod.isEncryptedSecret;
  });

  it('round-trips plaintext through encryptSecret/decryptSecret with unique IVs', () => {
    const plain = 'JBSWY3DPEHPK3PXP';
    const enc1 = encryptSecret(plain, TEST_KEY);
    const enc2 = encryptSecret(plain, TEST_KEY);

    expect(isEncryptedSecret(enc1)).toBe(true);
    expect(enc1).not.toBe(plain);
    expect(enc1).not.toBe(enc2); // fresh random IV every time
    expect(decryptSecret(enc1, TEST_KEY)).toBe(plain);
    expect(decryptSecret(enc2, TEST_KEY)).toBe(plain);
  });

  it('rejects tampered ciphertext and wrong keys', () => {
    const enc = encryptSecret('JBSWY3DPEHPK3PXP', TEST_KEY);
    const parts = enc.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3]}:${Buffer.from('corrupt').toString('base64')}`;

    expect(() => decryptSecret(tampered, TEST_KEY)).toThrow();
    expect(() => decryptSecret(enc, 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210')).toThrow();
    expect(() => decryptSecret('JBSWY3DPEHPK3PXP', TEST_KEY)).toThrow('SECRET_NOT_ENCRYPTED');
  });
});
