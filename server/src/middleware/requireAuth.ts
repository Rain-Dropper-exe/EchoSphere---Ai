// Express middleware that enforces Bearer JWT authentication on protected routes.
// Verifies the Authorization header's access token and attaches the decoded identity
// to `req.user` so downstream controllers and services know who is calling.

import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../lib/tokens.js';
import { AppError } from './errorHandler.js';

const HTTP_UNAUTHORIZED = 401;
const BEARER_PREFIX = 'Bearer ';

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string;
}

// Module augmentation adds `req.user` to Express's Request type globally,
// keeping route handlers strongly typed without `as any` casts.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith(BEARER_PREFIX)) {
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
    };
    next();
  } catch {
    next(new AppError(HTTP_UNAUTHORIZED, 'TOKEN_EXPIRED_OR_INVALID', 'Access token is invalid or expired'));
  }
}
