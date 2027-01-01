// Express router for /api/v1/auth endpoints (email/password, refresh rotation, logout, OAuth).
// Rate limits are applied to login and register to protect against brute-force attacks.

import { Router, type NextFunction, type Request, type Response } from 'express';
import { env } from '../../lib/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { createAuthRateLimiter } from '../../middleware/rateLimit.js';
import {
  loginController,
  logoutController,
  oauthCallbackController,
  providersController,
  refreshController,
  registerController,
  verifyTwoFactorLoginController,
} from './auth.controller.js';
import { isGithubOAuthEnabled, isGoogleOAuthEnabled, passport } from './passport.js';

const HTTP_NOT_IMPLEMENTED = 501;

// Named constants for auth rate-limiting windows (no unexplained magic numbers).
const AUTH_RATE_LIMIT_WINDOW_SECONDS = 60;
const LOGIN_MAX_REQUESTS_PER_WINDOW = 10;
const REGISTER_MAX_REQUESTS_PER_WINDOW = 5;

export const authRouter = Router();

authRouter.post(
  '/register',
  createAuthRateLimiter({
    action: 'register',
    windowSeconds: AUTH_RATE_LIMIT_WINDOW_SECONDS,
    maxRequests: REGISTER_MAX_REQUESTS_PER_WINDOW,
  }),
  registerController,
);

authRouter.post(
  '/login',
  createAuthRateLimiter({
    action: 'login',
    windowSeconds: AUTH_RATE_LIMIT_WINDOW_SECONDS,
    maxRequests: LOGIN_MAX_REQUESTS_PER_WINDOW,
  }),
  loginController,
);

authRouter.post('/refresh', refreshController);
authRouter.post('/logout', logoutController);
authRouter.post('/2fa/verify', verifyTwoFactorLoginController);
authRouter.get('/providers', providersController);

function ensureOAuthConfigured(enabled: boolean, providerName: string) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    if (!enabled) {
      next(
        new AppError(
          HTTP_NOT_IMPLEMENTED,
          'OAUTH_NOT_CONFIGURED',
          `${providerName} OAuth is not configured on this server (missing credentials).`,
        ),
      );
      return;
    }
    next();
  };
}

authRouter.get('/google', ensureOAuthConfigured(isGoogleOAuthEnabled(), 'Google'), (req, res, next) => {
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
  })(req, res, next);
});

authRouter.get(
  '/google/callback',
  ensureOAuthConfigured(isGoogleOAuthEnabled(), 'Google'),
  (req, res, next) => {
    passport.authenticate('google', {
      session: false,
      failureRedirect: `${env.CLIENT_ORIGIN}/login?error=oauth_failed`,
    })(req, res, next);
  },
  oauthCallbackController,
);

authRouter.get('/github', ensureOAuthConfigured(isGithubOAuthEnabled(), 'GitHub'), (req, res, next) => {
  passport.authenticate('github', {
    scope: ['user:email'],
    session: false,
  })(req, res, next);
});

authRouter.get(
  '/github/callback',
  ensureOAuthConfigured(isGithubOAuthEnabled(), 'GitHub'),
  (req, res, next) => {
    passport.authenticate('github', {
      session: false,
      failureRedirect: `${env.CLIENT_ORIGIN}/login?error=oauth_failed`,
    })(req, res, next);
  },
  oauthCallbackController,
);
