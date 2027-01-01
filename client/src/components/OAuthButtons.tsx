// client/src/components/OAuthButtons.tsx
// Renders "Continue with Google" and "Continue with GitHub" buttons backed by GET /api/v1/auth/providers.
// Queries the server so buttons reflect which OAuth strategies are actually configured via env vars.

import { useEffect, useState } from 'react';
import type { OAuthProviders } from '@echosphere/shared';
import { getOAuthProvidersApi, getOAuthStartUrl } from '../lib/api';

export default function OAuthButtons() {
  const [providers, setProviders] = useState<OAuthProviders | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getOAuthProvidersApi();
        if (active) {
          setProviders(result);
        }
      } catch {
        if (active) {
          setLoadFailed(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleOAuthClick = (provider: 'google' | 'github') => {
    // Full-page navigation lets Passport handle the 302 redirect to Google/GitHub and back.
    window.location.assign(getOAuthStartUrl(provider));
  };

  const googleEnabled = providers?.google === true;
  const githubEnabled = providers?.github === true;

  return (
    <div className="mt-5">
      <div className="relative my-4 flex items-center">
        <div className="flex-grow border-t border-[#3f4147]" />
        <span className="mx-3 flex-shrink text-xs font-medium uppercase tracking-wider text-[#949ba4]">
          Or continue with
        </span>
        <div className="flex-grow border-t border-[#3f4147]" />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => handleOAuthClick('google')}
          disabled={!googleEnabled}
          title={googleEnabled ? 'Sign in with Google' : 'Google OAuth is not configured on the server'}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#3f4147] bg-[#313338] px-3 py-2 text-sm font-medium text-[#f2f3f5] transition hover:bg-[#3a3c42] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.05 3.06v2.54h3.32c1.94-1.79 3.06-4.42 3.06-7.53 0-.27-.02-.54-.06-.8h-.6Z"
            />
            <path
              fill="currentColor"
              d="M12.17 22c2.77 0 5.1-.92 6.8-2.49l-3.32-2.54c-.92.62-2.1.99-3.48.99-2.68 0-4.95-1.81-5.76-4.24H2.98v2.62A10.25 10.25 0 0 0 12.17 22Z"
            />
            <path
              fill="currentColor"
              d="M6.41 13.72a6.16 6.16 0 0 1 0-3.92V7.18H2.98a10.25 10.25 0 0 0 0 9.16l3.43-2.62Z"
            />
            <path
              fill="currentColor"
              d="M12.17 5.56c1.51 0 2.86.52 3.92 1.54l2.94-2.94C17.26 2.52 14.94 1.5 12.17 1.5A10.25 10.25 0 0 0 2.98 7.18l3.43 2.62c.81-2.43 3.08-4.24 5.76-4.24Z"
            />
          </svg>
          Google
        </button>

        <button
          type="button"
          onClick={() => handleOAuthClick('github')}
          disabled={!githubEnabled}
          title={githubEnabled ? 'Sign in with GitHub' : 'GitHub OAuth is not configured on the server'}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border border-[#3f4147] bg-[#313338] px-3 py-2 text-sm font-medium text-[#f2f3f5] transition hover:bg-[#3a3c42] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="currentColor"
              d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-1.05-.01-1.9-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.38-2.22-.26-4.55-1.14-4.55-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.81-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"
            />
          </svg>
          GitHub
        </button>
      </div>

      {loadFailed ? (
        <p className="mt-2 text-center text-xs text-[#949ba4]">
          Could not check OAuth provider availability.
        </p>
      ) : providers && !googleEnabled && !githubEnabled ? (
        <p className="mt-2 text-center text-xs text-[#949ba4]">
          OAuth providers are not configured on the server (set env vars to enable).
        </p>
      ) : null}
    </div>
  );
}
