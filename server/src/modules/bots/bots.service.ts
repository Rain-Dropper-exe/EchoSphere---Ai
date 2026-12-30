// Service layer for server bot accounts and scoped BotTokens.
// Bots are regular User rows with `isBot = true` and `role = MEMBER`.
// The raw token is generated once and returned in the creation response; only its SHA-256 hash is persisted.

import crypto from 'node:crypto';
import type { BotPublic, BotScope, CreateBotRequest } from '@discord/shared';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { hashTokenSecret } from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';

const BOT_TOKEN_BYTES = 32; // 256 bits of cryptographic entropy
const HTTP_NOT_FOUND = 404;

export async function createBot(
  serverId: string,
  input: CreateBotRequest,
): Promise<{ bot: BotPublic; token: string }> {
  const userId = createId();
  const botTokenId = createId();
  const rawToken = `bot_${crypto.randomBytes(BOT_TOKEN_BYTES).toString('base64url')}`;
  const tokenHash = hashTokenSecret(rawToken);
  const botEmail = `bot_${userId.toLowerCase()}@bots.local`;

  const created = await prisma.$transaction(async (tx: typeof prisma) => {
    const user = await tx.user.create({
      data: {
        id: userId,
        email: botEmail,
        username: `${input.username}_${userId.slice(-4).toLowerCase()}`,
        passwordHash: null,
        isBot: true,
      },
      select: { id: true, username: true },
    });

    await tx.serverMember.create({
      data: {
        serverId,
        userId: user.id,
        role: 'MEMBER',
      },
    });

    const botToken = await tx.botToken.create({
      data: {
        id: botTokenId,
        userId: user.id,
        serverId,
        tokenHash,
        scopes: input.scopes,
      },
    });

    return { user, botToken };
  });

  return {
    bot: {
      id: created.botToken.id,
      userId: created.user.id,
      username: created.user.username,
      serverId: created.botToken.serverId,
      scopes: created.botToken.scopes as BotScope[],
      createdAt: created.botToken.createdAt.toISOString(),
      revokedAt: created.botToken.revokedAt ? created.botToken.revokedAt.toISOString() : null,
    },
    token: rawToken,
  };
}

export async function listBots(serverId: string): Promise<BotPublic[]> {
  const tokens = await prisma.botToken.findMany({
    where: { serverId },
    include: {
      user: { select: { username: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return tokens.map((t: {
    id: string;
    userId: string;
    serverId: string;
    scopes: string[];
    createdAt: Date;
    revokedAt: Date | null;
    user: { username: string };
  }) => ({
    id: t.id,
    userId: t.userId,
    username: t.user.username,
    serverId: t.serverId,
    scopes: t.scopes as BotScope[],
    createdAt: t.createdAt.toISOString(),
    revokedAt: t.revokedAt ? t.revokedAt.toISOString() : null,
  }));
}

export async function revokeBot(serverId: string, botId: string): Promise<void> {
  const updated = await prisma.botToken.updateMany({
    where: { id: botId, serverId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (updated.count === 0) {
    throw new AppError(HTTP_NOT_FOUND, 'BOT_NOT_FOUND', 'Bot not found or already revoked');
  }
}
