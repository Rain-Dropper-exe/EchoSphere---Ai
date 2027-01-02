// Automated Vitest tests for P5: SSRF IP/scheme blocking, XSS-safe HTML metadata
// parsing, and thread/pin Zod validation.

import { CreateThreadRequestSchema } from '@echosphere/shared';
import { describe, expect, it } from 'vitest';
import {
  assertSafeExternalUrl,
  createPinnedLookup,
  fetchSafeLinkPreview,
  isBlockedIp,
  parseLinkMetadata,
  stripHtmlTags,
} from '../lib/ssrf.js';

describe('P5 SSRF Protection, Metadata Sanitization & Threads', () => {
  it('blocks ALL loopback, private, link-local, multicast, unspecified, and IPv6 local IPs', () => {
    const blocked = [
      '0.0.0.0',
      '127.0.0.1',
      '127.255.255.254',
      '10.0.0.1',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.10',
      '169.254.169.254', // AWS/cloud metadata endpoint
      '100.64.0.1', // CGNAT
      '224.0.0.1', // multicast
      '::',
      '::1',
      '::ffff:127.0.0.1',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      'ff02::1',
      'not-an-ip',
    ];
    for (const ip of blocked) {
      expect(isBlockedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
    }

    expect(isBlockedIp('93.184.216.34')).toBe(false);
    expect(isBlockedIp('1.1.1.1')).toBe(false);
    expect(isBlockedIp('2606:2800:220:1:248:1893:25c8:1946')).toBe(false);
  });

  it('rejects non-http(s) schemes and localhost URLs', async () => {
    await expect(assertSafeExternalUrl('file:///etc/passwd')).rejects.toThrow('BLOCKED_SCHEME');
    await expect(assertSafeExternalUrl('ftp://example.com')).rejects.toThrow('BLOCKED_SCHEME');
    await expect(assertSafeExternalUrl('http://localhost:3001/health')).rejects.toThrow('BLOCKED_IP');
    await expect(assertSafeExternalUrl('http://127.0.0.1:6379')).rejects.toThrow('BLOCKED_IP');
    await expect(assertSafeExternalUrl('http://169.254.169.254/latest/meta-data')).rejects.toThrow(
      'BLOCKED_IP',
    );
  });

  it('strips HTML tags safely when parsing link preview metadata', () => {
    expect(stripHtmlTags('<b>Hello</b> <script>alert(1)</script> world')).toBe(
      'Hello alert(1) world',
    );
    const meta = parseLinkMetadata(
      'https://example.com',
      '<html><head><title>Example <b>Site</b></title><meta name="description" content="Safe desc"></head></html>',
    );
    expect(meta.title).toBe('Example Site');
    expect(meta.description).toBe('Safe desc');
  });

  it('validates thread creation requests', () => {
    expect(CreateThreadRequestSchema.safeParse({ parentMessageId: 'm1', name: 'Follow-up' }).success).toBe(
      true,
    );
    expect(CreateThreadRequestSchema.safeParse({ parentMessageId: 'm1', name: '' }).success).toBe(
      false,
    );
  });

  it('pins the validated IP via createPinnedLookup for both single and all lookup modes', async () => {
    const lookup = createPinnedLookup('93.184.216.34', 4);

    const single = await new Promise<{ address: string; family: number }>((resolve, reject) => {
      lookup('evil-rebind.example', {}, (err, address, family) => {
        if (err) reject(err);
        else resolve({ address: String(address), family });
      });
    });
    expect(single).toEqual({ address: '93.184.216.34', family: 4 });

    const all = await new Promise<Array<{ address: string; family: number }>>((resolve, reject) => {
      lookup('evil-rebind.example', { all: true }, (err, addresses) => {
        if (err) reject(err);
        else resolve(addresses as Array<{ address: string; family: number }>);
      });
    });
    expect(all).toEqual([{ address: '93.184.216.34', family: 4 }]);
  });

  it('re-validates every redirect hop and blocks redirects to internal/metadata IPs', async () => {
    await expect(
      fetchSafeLinkPreview('http://93.184.216.34/start', async () => ({
        statusCode: 302,
        location: 'http://169.254.169.254/latest/meta-data/',
        contentType: 'text/plain',
        body: '',
      })),
    ).rejects.toThrow('BLOCKED_IP');

    await expect(
      fetchSafeLinkPreview('http://93.184.216.34/start', async () => ({
        statusCode: 302,
        location: 'http://127.0.0.1:3001/health',
        contentType: 'text/plain',
        body: '',
      })),
    ).rejects.toThrow('BLOCKED_IP');

    // Allows safe redirect hop and parses HTML from destination
    let calls = 0;
    const preview = await fetchSafeLinkPreview('http://93.184.216.34/a', async (target) => {
      calls += 1;
      if (calls === 1) {
        expect(target.pinnedIp).toBe('93.184.216.34');
        return {
          statusCode: 301,
          location: 'http://93.184.216.34/b',
          contentType: 'text/plain',
          body: '',
        };
      }
      return {
        statusCode: 200,
        location: undefined,
        contentType: 'text/html; charset=utf-8',
        body: '<html><head><title>Final Page</title></head></html>',
      };
    });
    expect(calls).toBe(2);
    expect(preview.title).toBe('Final Page');
    expect(preview.url).toBe('http://93.184.216.34/b');

    // Caps redirect chain
    await expect(
      fetchSafeLinkPreview('http://93.184.216.34/loop', async () => ({
        statusCode: 302,
        location: 'http://93.184.216.34/loop',
        contentType: 'text/plain',
        body: '',
      })),
    ).rejects.toThrow('TOO_MANY_REDIRECTS');
  });
});
