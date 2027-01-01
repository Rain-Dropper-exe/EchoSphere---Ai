// Express routers for PostgreSQL full-text search (/api/v1/search)
// and the server-side Tenor GIF picker proxy (/api/v1/gifs/search).

import {
  SearchQuerySchema,
  type GifSearchResponse,
  type SearchResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { env } from '../../lib/env.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_IMPLEMENTED = 501;

// Returns the list of channel IDs accessible to the caller (server member OR DM ChannelMember).
export async function getAccessibleChannelIds(
  userId: string,
  filterServerId?: string,
  filterChannelId?: string,
): Promise<string[]> {
  const serverMemberships = await prisma.serverMember.findMany({
    where: { userId, ...(filterServerId ? { serverId: filterServerId } : {}) },
    select: { serverId: true },
  });
  const serverIds = serverMemberships.map((m: { serverId: string }) => m.serverId);

  const serverChannels =
    serverIds.length > 0
      ? await prisma.channel.findMany({
          where: { serverId: { in: serverIds } },
          select: { id: true },
        })
      : [];

  const dmMemberships = filterServerId
    ? []
    : await prisma.channelMember.findMany({
        where: { userId },
        select: { channelId: true },
      });

  const allowed = new Set<string>([
    ...serverChannels.map((c: { id: string }) => c.id),
    ...dmMemberships.map((d: { channelId: string }) => d.channelId),
  ]);

  if (filterChannelId) {
    return allowed.has(filterChannelId) ? [filterChannelId] : [];
  }
  return Array.from(allowed);
}

export const searchRouter = Router();
searchRouter.use(requireAuth);

searchRouter.get('/', async (req, res, next) => {
  try {
    const parsed = SearchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid search query',
        ),
      );
      return;
    }

    const { q, serverId, channelId, from, limit } = parsed.data;
    const accessibleChannelIds = await getAccessibleChannelIds(
      req.authUser!.id,
      serverId,
      channelId,
    );

    if (accessibleChannelIds.length === 0) {
      const empty: SearchResponse = { results: [] };
      res.json(empty);
      return;
    }

    // Uses PostgreSQL generated tsvector column + GIN index (0005_social_and_search migration).
    // Strictly filtered to `accessibleChannelIds` so private channels can never leak.
    const rows = await prisma.$queryRaw<
      Array<{
        messageId: string;
        channelId: string;
        serverId: string | null;
        authorId: string;
        authorUsername: string;
        content: string;
        snippet: string;
        rank: number;
        createdAt: Date;
      }>
    >`
      SELECT
        m.id AS "messageId",
        m."channelId" AS "channelId",
        c."serverId" AS "serverId",
        m."authorId" AS "authorId",
        u.username AS "authorUsername",
        m.content AS content,
        ts_headline('english', m.content, plainto_tsquery('english', ${q}), 'MaxFragments=2, MaxWords=18') AS snippet,
        ts_rank(m."searchVector", plainto_tsquery('english', ${q})) AS rank,
        m."createdAt" AS "createdAt"
      FROM "Message" m
      INNER JOIN "Channel" c ON c.id = m."channelId"
      INNER JOIN "User" u ON u.id = m."authorId"
      WHERE m."deletedAt" IS NULL
        AND m."channelId" = ANY(${accessibleChannelIds}::text[])
        AND m."searchVector" @@ plainto_tsquery('english', ${q})
        AND (${from ?? null}::text IS NULL OR u.username = ${from ?? null}::text)
      ORDER BY rank DESC, m.id DESC
      LIMIT ${limit}
    `;

    const body: SearchResponse = {
      results: rows.map((r: {
        messageId: string;
        channelId: string;
        serverId: string | null;
        authorId: string;
        authorUsername: string;
        content: string;
        snippet: string;
        rank: number;
        createdAt: Date;
      }) => ({
        messageId: r.messageId,
        channelId: r.channelId,
        serverId: r.serverId,
        authorId: r.authorId,
        authorUsername: r.authorUsername,
        content: r.content,
        snippet: r.snippet,
        rank: Number(r.rank),
        createdAt: new Date(r.createdAt).toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

export const gifsRouter = Router();
gifsRouter.use(requireAuth);

gifsRouter.get('/search', async (req, res, next) => {
  try {
    if (!env.TENOR_API_KEY) {
      next(
        new AppError(
          HTTP_NOT_IMPLEMENTED,
          'GIF_NOT_CONFIGURED',
          'GIF search is not configured on this server (missing TENOR_API_KEY).',
        ),
      );
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit ?? 20) || 20, 1), 30);
    const url = new URL('https://tenor.googleapis.com/v2/search');
    url.searchParams.set('q', q || 'trending');
    url.searchParams.set('key', env.TENOR_API_KEY);
    url.searchParams.set('limit', String(limit));

    const upstream = await fetch(url);
    if (!upstream.ok) {
      next(new AppError(502, 'GIF_UPSTREAM_ERROR', 'Failed to fetch GIFs from Tenor'));
      return;
    }

    const data = (await upstream.json()) as {
      results?: Array<{
        id: string;
        title?: string;
        media_formats?: {
          gif?: { url: string };
          tinygif?: { url: string };
        };
      }>;
    };

    const body: GifSearchResponse = {
      gifs: (data.results ?? [])
        .filter((item) => item.media_formats?.gif?.url)
        .map((item) => ({
          id: item.id,
          title: item.title ?? '',
          url: item.media_formats!.gif!.url,
          previewUrl: item.media_formats?.tinygif?.url ?? item.media_formats!.gif!.url,
        })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});
