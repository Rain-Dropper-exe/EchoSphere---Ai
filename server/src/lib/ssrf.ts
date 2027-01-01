// Strict SSRF-safe link preview fetcher using Node built-in dns, net, and fetch.
// Blocks non-HTTP(S) schemes and ALL loopback, private, link-local, multicast,
// and unspecified IPv4/IPv6 addresses before fetching remote HTML metadata.

import dns from 'node:dns/promises';
import net from 'node:net';
import type { LinkPreview } from '@echosphere/shared';

const PREVIEW_TIMEOUT_MS = 3_000;
const PREVIEW_MAX_BYTES = 128 * 1024; // 128 KB

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  return (
    ((parts[0] ?? 0) << 24) |
    ((parts[1] ?? 0) << 16) |
    ((parts[2] ?? 0) << 8) |
    (parts[3] ?? 0)
  ) >>> 0;
}

function inCidr4(ip: string, base: string, prefixLen: number): boolean {
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

// Returns true if an IPv4 or IPv6 literal is unsafe for outbound server fetches.
export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const version = net.isIP(ip);

  if (version === 4) {
    return (
      inCidr4(ip, '0.0.0.0', 8) || // unspecified / "this network"
      inCidr4(ip, '10.0.0.0', 8) || // RFC 1918 private
      inCidr4(ip, '100.64.0.0', 10) || // CGNAT
      inCidr4(ip, '127.0.0.0', 8) || // loopback
      inCidr4(ip, '169.254.0.0', 16) || // link-local / cloud metadata
      inCidr4(ip, '172.16.0.0', 12) || // RFC 1918 private
      inCidr4(ip, '192.168.0.0', 16) || // RFC 1918 private
      inCidr4(ip, '224.0.0.0', 4) || // multicast
      inCidr4(ip, '240.0.0.0', 4) // reserved
    );
  }

  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
    if (ip.startsWith('::ffff:')) {
      const mapped = ip.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) return isBlockedIp(mapped);
    }
    // fc00::/7 unique local, fe80::/10 link-local, ff00::/8 multicast
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
    if (
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb')
    ) {
      return true;
    }
    if (ip.startsWith('ff')) return true;
    return false;
  }

  return true;
}

export function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

function extractMeta(html: string, pattern: RegExp): string | null {
  const match = pattern.exec(html);
  if (!match || !match[1]) return null;
  const cleaned = stripHtmlTags(match[1]);
  return cleaned.length > 0 ? cleaned.slice(0, 240) : null;
}

export function parseLinkMetadata(url: string, html: string): LinkPreview {
  const title =
    extractMeta(html, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ??
    extractMeta(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const description =
    extractMeta(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ??
    extractMeta(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const siteName = extractMeta(
    html,
    /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
  );
  return { url, title, description, siteName };
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('INVALID_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('BLOCKED_SCHEME');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) !== 0) {
    if (isBlockedIp(host)) throw new Error('BLOCKED_IP');
    return parsed;
  }

  if (host.toLowerCase() === 'localhost') {
    throw new Error('BLOCKED_IP');
  }

  const records = await dns.lookup(host, { all: true });
  if (records.length === 0) throw new Error('DNS_FAILED');
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error('BLOCKED_IP');
    }
  }
  return parsed;
}

export async function fetchSafeLinkPreview(rawUrl: string): Promise<LinkPreview> {
  const safeUrl = await assertSafeExternalUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PREVIEW_TIMEOUT_MS);

  try {
    const res = await fetch(safeUrl, {
      redirect: 'manual',
      signal: controller.signal,
      headers: { 'User-Agent': 'EchoSphereLinkPreview/1.0' },
    });
    if (!res.ok) {
      return { url: safeUrl.toString(), title: null, description: null, siteName: null };
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('text/html')) {
      return { url: safeUrl.toString(), title: null, description: null, siteName: null };
    }

    const reader = res.body?.getReader();
    if (!reader) {
      return { url: safeUrl.toString(), title: null, description: null, siteName: null };
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (total < PREVIEW_MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.byteLength;
    }
    await reader.cancel().catch(() => undefined);

    const html = Buffer.concat(chunks).toString('utf8').slice(0, PREVIEW_MAX_BYTES);
    return parseLinkMetadata(safeUrl.toString(), html);
  } finally {
    clearTimeout(timer);
  }
}
