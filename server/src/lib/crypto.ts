// AES-256-GCM authenticated encryption helpers for secrets stored at rest (e.g., TOTP secrets).
// Ciphertext format: `enc:v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`.

import crypto from 'node:crypto';
import { env } from './env.js';

const PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit GCM recommended nonce length

function deriveKey(rawKey: string): Buffer {
  // Accept either a 64-char hex key, 44-char base64 32-byte key, or derive 32 bytes via SHA-256.
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, 'hex');
  }
  const maybeBase64 = Buffer.from(rawKey, 'base64');
  if (maybeBase64.length === 32 && maybeBase64.toString('base64') === rawKey) {
    return maybeBase64;
  }
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest();
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function encryptSecret(plaintext: string, keyOverride?: string): string {
  const key = deriveKey(keyOverride ?? env.TOTP_ENCRYPTION_KEY);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string, keyOverride?: string): string {
  if (!isEncryptedSecret(stored)) {
    throw new Error('SECRET_NOT_ENCRYPTED');
  }
  const parts = stored.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('INVALID_ENCRYPTED_SECRET_FORMAT');
  }
  const [ivB64, authTagB64, ciphertextB64] = parts as [string, string, string];
  const key = deriveKey(keyOverride ?? env.TOTP_ENCRYPTION_KEY);
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const ciphertext = Buffer.from(ciphertextB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
