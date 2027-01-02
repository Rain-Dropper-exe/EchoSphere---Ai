// Strict SSRF-safe link preview fetcher using Node built-in dns, net, http, and https.
// Blocks non-HTTP(S) schemes and ALL loopback, private, link-local, multicast,
// and unspecified IPv4/IPv6 addresses, PINS the validated resolved IP on the outbound
// socket (preventing DNS rebinding), and re-validates every redirect hop.

import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { LookupFunction } from 'node:net';
import type { LinkPreview } from '@echosphere/shared';

const PREVIEW_TIMEOUT_MS = 3_000;
const PREVIEW_MAX_BYTES = 128 * 1024; // 128 KB
const MAX_REDIRECT_HOPS = 3;

export interface ResolvedExternalTarget {
  url: URL;
  pinnedIp: string;
  family: 4 | 6;
}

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

export async function resolveSafeExternalTarget(rawUrl: string): Promise<ResolvedExternalTarget> {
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
  const literalFamily = net.isIP(host);
  if (literalFamily !== 0) {
    if (isBlockedIp(host)) throw new Error('BLOCKED_IP');
    return { url: parsed, pinnedIp: host, family: literalFamily as 4 | 6 };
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
  const primary = records[0]!;
  return {
    url: parsed,
    pinnedIp: primary.address,
    family: (primary.family === 6 ? 6 : 4),
  };
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const resolved = await resolveSafeExternalTarget(rawUrl);
  return resolved.url;
}

/**
 * Returns a Node net `lookup` function that always resolves to the single
 * pre-validated IP address, preventing DNS rebinding between check and connect.
 */
export function createPinnedLookup(pinnedIp: string, family: 4 | 6): LookupFunction {
  return (_hostname, options, callback) => {
    if (typeof options === 'object' && options !== null && options.all) {
      callback(null, [{ address: pinnedIp, family }]);
      return;
    }
    callback(null, pinnedIp, family);
  };
}

interface RawHttpResult {
  statusCode: number;
  location: string | undefined;
  contentType: string;
  body: string;
}

function requestWithPinnedIp(target: ResolvedExternalTarget, timeoutMs: number): Promise<RawHttpResult> {
  const isHttps = target.url.protocol === 'https:';
  const transport = isHttps ? https : http;
  const hostHeader = target.url.host;
  const servername = net.isIP(target.url.hostname.replace(/^\[|\]$/g, ''))
    ? undefined
    : target.url.hostname;

  return new Promise<RawHttpResult>((resolve, reject) => {
    const req = transport.request(
      {
        protocol: target.url.protocol,
        hostname: target.url.hostname,
        port: target.url.port || (isHttps ? 443 : 80),
        path: `${target.url.pathname}${target.url.search}`,
        method: 'GET',
        timeout: timeoutMs,
        lookup: createPinnedLookup(target.pinnedIp, target.family),
        ...(isHttps && servername ? { servername } : {}),
        headers: {
          Host: hostHeader,
          'User-Agent': 'EchoSphereLinkPreview/1.0',
          Accept: 'text/html',
        },
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        const locationHeader = res.headers.location;
        const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
        const contentType = String(res.headers['content-type'] ?? '');

        if (statusCode >= 300 && statusCode < 400 && location) {
          res.resume();
          resolve({ statusCode, location, contentType, body: '' });
          return;
        }

        if (statusCode < 200 || statusCode >= 300 || !contentType.toLowerCase().includes('text/html')) {
          res.resume();
          resolve({ statusCode, location, contentType, body: '' });
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          if (total < PREVIEW_MAX_BYTES) {
            const slice = chunk.subarray(0, PREVIEW_MAX_BYTES - total);
            chunks.push(slice);
            total += slice.byteLength;
          }
          if (total >= PREVIEW_MAX_BYTES) {
            res.destroy();
          }
        });
        res.on('end', () => {
          resolve({
            statusCode,
            location,
            contentType,
            body: Buffer.concat(chunks).toString('utf8').slice(0, PREVIEW_MAX_BYTES),
          });
        });
        res.on('close', () => {
          if (total >= PREVIEW_MAX_BYTES) {
            resolve({
              statusCode,
              location,
              contentType,
              body: Buffer.concat(chunks).toString('utf8').slice(0, PREVIEW_MAX_BYTES),
            });
          }
        });
        res.on('error', reject);
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error('PREVIEW_TIMEOUT'));
    });
    req.on('error', reject);
    req.end();
  });
}

export async function fetchSafeLinkPreview(
  rawUrl: string,
  requester: (target: ResolvedExternalTarget, timeoutMs: number) => Promise<RawHttpResult> = requestWithPinnedIp,
): Promise<LinkPreview> {
  let currentUrl = rawUrl;
  const deadline = Date.now() + PREVIEW_TIMEOUT_MS;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const remainingMs = Math.max(100, deadline - Date.now());
    const target = await resolveSafeExternalTarget(currentUrl);
    const res = await requester(target, remainingMs);

    if (res.statusCode >= 300 && res.statusCode < 400 && res.location) {
      if (hop === MAX_REDIRECT_HOPS) {
        throw new Error('TOO_MANY_REDIRECTS');
      }
      currentUrl = new URL(res.location, target.url).toString();
      continue;
    }

    if (res.statusCode < 200 || res.statusCode >= 300 || !res.contentType.toLowerCase().includes('text/html')) {
      return { url: target.url.toString(), title: null, description: null, siteName: null };
    }

    return parseLinkMetadata(target.url.toString(), res.body);
  }

  throw new Error('TOO_MANY_REDIRECTS');
}
