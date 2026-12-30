// Passport OAuth 2.0 strategy configuration for Google and GitHub.
// Passport is Express's standard authentication middleware ecosystem.
// Strategies are only registered when their environment variables are present,
// allowing the server to boot cleanly in local dev without OAuth keys ("needs keys").

import passport from 'passport';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from '../../lib/env.js';
import { findOrCreateOAuthUser } from './auth.service.js';

export function isGoogleOAuthEnabled(): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function isGithubOAuthEnabled(): boolean {
  return Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);
}

let configured = false;

export function configurePassport(): void {
  if (configured) return;
  configured = true;

  if (isGoogleOAuthEnabled()) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
          callbackURL:
            env.GOOGLE_CALLBACK_URL ?? `${env.SERVER_URL}/api/v1/auth/google/callback`,
        },
        async (_accessToken, _refreshToken, profile, done) => {
          try {
            const primaryEmail = profile.emails?.find((e) => e.verified === true)?.value;
            if (!primaryEmail) {
              done(new Error('Google account does not expose a verified email'));
              return;
            }
            const user = await findOrCreateOAuthUser({
              provider: 'google',
              providerAccountId: profile.id,
              email: primaryEmail,
              displayName: profile.displayName || primaryEmail.split('@')[0] || 'user',
            });
            done(null, user);
          } catch (err) {
            done(err as Error);
          }
        },
      ),
    );
  }

  if (isGithubOAuthEnabled()) {
    passport.use(
      new GitHubStrategy(
        {
          clientID: env.GITHUB_CLIENT_ID!,
          clientSecret: env.GITHUB_CLIENT_SECRET!,
          callbackURL:
            env.GITHUB_CALLBACK_URL ?? `${env.SERVER_URL}/api/v1/auth/github/callback`,
          scope: ['user:email'],
        },
        async (
          _accessToken: string,
          _refreshToken: string,
          profile: {
            id: string;
            username?: string;
            displayName?: string;
            emails?: Array<{ value: string; verified?: boolean }>;
          },
          done: (error: Error | null, user?: Express.User | false) => void,
        ) => {
          try {
            const primaryEmail = profile.emails?.find((e) => e.verified === true)?.value;
            if (!primaryEmail) {
              done(new Error('GitHub account does not expose a verified email'));
              return;
            }
            const user = await findOrCreateOAuthUser({
              provider: 'github',
              providerAccountId: profile.id,
              email: primaryEmail,
              displayName: profile.username || profile.displayName || primaryEmail.split('@')[0] || 'user',
            });
            done(null, user);
          } catch (err) {
            done(err as Error);
          }
        },
      ),
    );
  }
}

export { passport };
