// HMAC-SHA256 signing and verification helpers for outgoing webhooks.
// Receivers recompute the HMAC using their shared secret and compare with
// the `X-EchoSphere-Signature-256` header to verify authenticity and integrity.

import crypto from 'node:crypto';

export const WEBHOOK_SIGNATURE_HEADER = 'X-EchoSphere-Signature-256';
export const WEBHOOK_EVENT_HEADER = 'X-EchoSphere-Event';
export const WEBHOOK_DELIVERY_HEADER = 'X-EchoSphere-Delivery';

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('base64url')}`;
}

export function signWebhookPayload(payload: string, secret: string): string {
  const digest = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

export function verifyWebhookSignature(
  payload: string,
  secret: string,
  signatureHeader: string,
): boolean {
  const expected = signWebhookPayload(payload, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
