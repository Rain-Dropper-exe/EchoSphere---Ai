// Automated Vitest tests for V5 pure logic and validation:
// presign validation (size & MIME allowlist), webhook HMAC signing/verification,
// mention parsing (@username & @everyone), slash command parsing, and safe filenames.

import {
  MAX_UPLOAD_BYTES,
  PresignUploadRequestSchema,
} from '@echosphere/shared';
import { describe, expect, it } from 'vitest';
import { parseMentions, parseSlashCommand } from '../lib/mentions.js';
import {
  generateWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../lib/webhooks.js';

describe('V5 Presign validation, Webhook HMAC, Mentions & Slash Commands', () => {
  it('sanitizes path traversal and unsafe characters from filenames', async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
    const { sanitizeFilename } = await import('../lib/s3.js');
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('my cool image (1).png')).toBe('my_cool_image_1_.png');
    expect(sanitizeFilename('')).toBe('file');
  });

  it('validates presigned upload MIME allowlist and max file size', () => {
    const valid = PresignUploadRequestSchema.safeParse({
      filename: 'screenshot.png',
      contentType: 'image/png',
      sizeBytes: 1024,
      purpose: 'attachment',
    });
    expect(valid.success).toBe(true);

    const tooLarge = PresignUploadRequestSchema.safeParse({
      filename: 'huge.png',
      contentType: 'image/png',
      sizeBytes: MAX_UPLOAD_BYTES + 1,
    });
    expect(tooLarge.success).toBe(false);

    const badMime = PresignUploadRequestSchema.safeParse({
      filename: 'malware.exe',
      contentType: 'application/x-msdownload',
      sizeBytes: 128,
    });
    expect(badMime.success).toBe(false);
  });

  it('signs and verifies outgoing webhook payloads with HMAC-SHA256', () => {
    const secret = generateWebhookSecret();
    const payload = JSON.stringify({ type: 'message.created', ok: true });

    const signature = signWebhookPayload(payload, secret);
    expect(signature.startsWith('sha256=')).toBe(true);
    expect(verifyWebhookSignature(payload, secret, signature)).toBe(true);
    expect(verifyWebhookSignature(payload + ' ', secret, signature)).toBe(false);
    expect(verifyWebhookSignature(payload, 'wrong-secret', signature)).toBe(false);
  });

  it('parses @username and @everyone mentions accurately with deduplication', () => {
    const result = parseMentions('Hey @alice and @bob, check with @alice! @everyone please review');
    expect(result.hasEveryone).toBe(true);
    expect(result.usernames).toEqual(['alice', 'bob']);

    const none = parseMentions('email me at user@example.com');
    expect(none.hasEveryone).toBe(false);
    expect(none.usernames).toEqual([]);
  });

  it('parses slash command invocations cleanly', () => {
    expect(parseSlashCommand('/summarize last 50 messages')).toEqual({
      name: 'summarize',
      args: 'last 50 messages',
    });
    expect(parseSlashCommand('/ping')).toEqual({ name: 'ping', args: '' });
    expect(parseSlashCommand('not a /command')).toBeNull();
  });
});
