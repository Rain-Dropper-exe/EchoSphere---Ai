// client/src/pages/OAuthCallbackPage.tsx
// Landing route (/auth/callback) after Google or GitHub OAuth redirects back from the server.
// Exchanges the newly set HttpOnly refresh_token cookie for an in-memory access token.

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { silentRefresh } from '../lib/api';

export default function OAuthCallbackPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await silentRefresh();
      if (!active) {
        return;
      }
      if (token) {
        navigate('/', { replace: true });
      } else {
        navigate('/login?error=oauth_failed', { replace: true });
      }
    })();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e1f22] text-[#f2f3f5]">
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-[#3f4147] border-t-[#5865f2]"
          aria-hidden="true"
        />
        <p className="text-sm text-[#949ba4]">Completing sign-in…</p>
      </div>
    </main>
  );
}
