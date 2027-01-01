// Express middleware that enforces authentication on protected routes.
// Supports both human users (`Authorization: Bearer <jwt>`) and bot accounts
// (`Authorization: Bot <token>`), attaching the decoded identity to `req.authUser`.

import type { BotScope } from '@echosphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { hashTokenSecret, verifyAccessToken } from '../lib/tokens.js';
import { AppError } from './errorHandler.js';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const BEARER_PREFIX = 'Bearer ';
const BOT_PREFIX = 'Bot ';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
  isBot: boolean;
  scopes: string[];
  botServerId?: string;
}

// Module augmentation adds `req.authUser` to Express's Request type globally,
// keeping route handlers strongly typed without `as any` casts.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    next(new AppError(HTTP_UNAUTHORIZED, 'UNAUTHORIZED', 'Missing authorization header'));
    return;
  }

  if (authHeader.startsWith(BOT_PREFIX)) {
    const rawToken = authHeader.slice(BOT_PREFIX.length).trim();
    if (!rawToken) {
      next(new AppError(HTTP_UNAUTHORIZED, 'UNAUTHORIZED', 'Bot token is required'));
      return;
    }

    try {
      const tokenHash = hashTokenSecret(rawToken);
      const botToken = await prisma.botToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: { id: true, username: true, email: true, isBot: true },
          },
        },
      });

      if (!botToken || botToken.revokedAt !== null || !botToken.user.isBot) {
        next(new AppError(HTTP_UNAUTHORIZED, 'BOT_TOKEN_INVALID', 'Bot token is invalid or revoked'));
        return;
      }

      req.authUser = {
        id: botToken.user.id,
        username: botToken.user.username,
        email: botToken.user.email,
        isBot: true,
        scopes: botToken.scopes,
        botServerId: botToken.serverId,
      };
      next();
    } catch (err) {
      next(err);
    }
    return;
  }

  if (!authHeader.startsWith(BEARER_PREFIX)) {
    next(new AppError(HTTP_UNAUTHORIZED, 'UNAUTHORIZED', 'Missing or invalid authorization header'));
    return;
  }

  const token = authHeader.slice(BEARER_PREFIX.length).trim();
  if (!token) {
    next(new AppError(HTTP_UNAUTHORIZED, 'UNAUTHORIZED', 'Access token is required'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    req.authUser = {
      id: payload.sub,
      username: payload.username,
      email: payload.email,
      isBot: false,
      scopes: [],
    };
    next();
  } catch {
    next(new AppError(HTTP_UNAUTHORIZED, 'TOKEN_EXPIRED_OR_INVALID', 'Access token is invalid or expired'));
  }
}

// Checks bot token scopes while letting human users pass through (humans are governed by RBAC roles).
export function requireBotScope(scope: BotScope) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authUser = req.authUser;
    if (!authUser) {
      next(new AppError(HTTP_UNAUTHORIZED, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (authUser.isBot && !authUser.scopes.includes(scope)) {
      next(
        new AppError(
          HTTP_FORBIDDEN,
          'INSUFFICIENT_SCOPE',
          `Bot token is missing required scope: ${scope}`,
        ),
      );
      return;
    }
    next();
  };
}
