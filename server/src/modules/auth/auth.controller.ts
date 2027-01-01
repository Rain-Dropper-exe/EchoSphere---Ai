// HTTP controller layer for /api/v1/auth endpoints.
// Controllers only validate input with @echosphere/shared Zod schemas, call auth.service.ts,
// set/clear the HttpOnly refresh cookie, and send JSON or redirects.

import {
  LoginRequestSchema,
  RegisterRequestSchema,
  VerifyTwoFactorLoginRequestSchema,
  type LoginChallengeResponse,
  type OAuthProviders,
  type UserPublic,
} from '@echosphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../../lib/env.js';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from '../../lib/tokens.js';
import { AppError } from '../../middleware/errorHandler.js';
import { prisma } from '../../lib/prisma.js';
import {
  createTwoFactorChallenge,
  verifyTwoFactorChallenge,
} from '../account/account.service.js';
import {
  getUserPublicById,
  issueSessionForUser,
  loginUser,
  logoutSession,
  refreshSession,
  registerUser,
} from './auth.service.js';
import { isGithubOAuthEnabled, isGoogleOAuthEnabled } from './passport.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

function readRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = RegisterRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? 'Invalid registration data';
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', firstError));
      return;
    }

    const session = await registerUser(parsed.data);
    setRefreshCookie(res, session.refreshTokenRaw);
    res.status(HTTP_CREATED).json(session.auth);
  } catch (err) {
    next(err);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = LoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? 'Invalid login data';
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', firstError));
      return;
    }

    const session = await loginUser(parsed.data);

    // P2: if the user has TOTP 2FA enabled, hold session creation and issue a 5m challenge.
    const userRow = await prisma.user.findUnique({
      where: { id: session.auth.user.id },
      select: { totpEnabled: true },
    });
    if (userRow?.totpEnabled) {
      const challengeToken = await createTwoFactorChallenge(session.auth.user.id);
      const challenge: LoginChallengeResponse = { requires2FA: true, challengeToken };
      res.json(challenge);
      return;
    }

    setRefreshCookie(res, session.refreshTokenRaw);
    res.json(session.auth);
  } catch (err) {
    next(err);
  }
}

export async function verifyTwoFactorLoginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = VerifyTwoFactorLoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Challenge token and code required'));
      return;
    }
    const userId = await verifyTwoFactorChallenge(parsed.data.challengeToken, parsed.data.code);
    const user = await getUserPublicById(userId);
    const session = await issueSessionForUser(user);
    setRefreshCookie(res, session.refreshTokenRaw);
    res.json(session.auth);
  } catch (err) {
    next(err);
  }
}

export async function refreshController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawCookie = readRefreshCookie(req);
    const session = await refreshSession(rawCookie);
    setRefreshCookie(res, session.refreshTokenRaw);
    res.json(session.auth);
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawCookie = readRefreshCookie(req);
    await logoutSession(rawCookie);
    clearRefreshCookie(res);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
}

export function providersController(_req: Request, res: Response): void {
  const body: OAuthProviders = {
    google: isGoogleOAuthEnabled(),
    github: isGithubOAuthEnabled(),
  };
  res.json(body);
}

// After Passport verifies an OAuth callback, we issue our own refresh cookie and
// redirect to the React app's callback page, which performs a silent /refresh to
// place the short-lived access token into memory.
export async function oauthCallbackController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const oauthUser = req.user as UserPublic | undefined;
    if (!oauthUser) {
      res.redirect(`${env.CLIENT_ORIGIN}/login?error=oauth_failed`);
      return;
    }

    const session = await issueSessionForUser(oauthUser);
    setRefreshCookie(res, session.refreshTokenRaw);
    res.redirect(`${env.CLIENT_ORIGIN}/auth/callback`);
  } catch (err) {
    next(err);
  }
}
