// client/src/pages/HomePage.tsx
// Protected home view rendered once a user is authenticated.
// Displays the real current user fetched via GET /api/v1/users/me and provides a Logout action.

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, getMeApi, logoutApi } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

export default function HomePage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const [meError, setMeError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Confirm the access token works against the protected /api/v1/users/me endpoint on load.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getMeApi();
        if (active) {
          setUser(result.user);
          setMeError(null);
        }
      } catch (err) {
        if (active) {
          setMeError(err instanceof ApiError ? err.message : 'Could not load your profile.');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [setUser]);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutApi();
    } finally {
      setIsLoggingOut(false);
      navigate('/login', { replace: true });
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e1f22] px-4 py-12 text-[#f2f3f5]">
      <div className="w-full max-w-xl rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#3f4147] pb-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5865f2] text-sm font-bold text-white shadow"
              aria-hidden="true"
            >
              {user ? user.username.slice(0, 2).toUpperCase() : 'DC'}
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight text-[#f2f3f5]">
                Signed in as {user?.username ?? '…'}
              </h1>
              <p className="text-xs text-[#949ba4]">
                V2 Authentication · Session active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            className="cursor-pointer rounded-md bg-[#da373c] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#b82d31] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoggingOut ? 'Signing out…' : 'Log Out'}
          </button>
        </header>

        <section className="mt-5 space-y-4">
          {meError && (
            <div
              role="alert"
              className="rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-sm text-[#f27477]"
            >
              {meError}
            </div>
          )}

          {user && (
            <div className="rounded-lg border border-[#3f4147] bg-[#232428] p-4">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#949ba4]">
                Account Details (<code className="text-[#dbdee1]">/api/v1/users/me</code>)
              </h2>
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-md bg-[#313338] p-3">
                  <dt className="text-xs text-[#949ba4]">Username</dt>
                  <dd className="mt-1 font-medium text-[#f2f3f5]">{user.username}</dd>
                </div>
                <div className="rounded-md bg-[#313338] p-3">
                  <dt className="text-xs text-[#949ba4]">Email</dt>
                  <dd className="mt-1 truncate font-medium text-[#f2f3f5]" title={user.email}>
                    {user.email}
                  </dd>
                </div>
                <div className="rounded-md bg-[#313338] p-3 sm:col-span-2">
                  <dt className="text-xs text-[#949ba4]">User ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs text-[#dbdee1]">{user.id}</dd>
                </div>
                <div className="rounded-md bg-[#313338] p-3 sm:col-span-2">
                  <dt className="text-xs text-[#949ba4]">Joined</dt>
                  <dd className="mt-1 text-xs text-[#dbdee1]">
                    {new Date(user.createdAt).toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="rounded-lg border border-[#3f4147] bg-[#313338] px-4 py-3 text-xs text-[#949ba4]">
            Your short-lived access token is stored strictly in memory (Zustand) and automatically
            refreshed using an HttpOnly cookie. Servers, channels, and messaging arrive in V3.
          </div>
        </section>

        <footer className="mt-5 flex items-center justify-between border-t border-[#3f4147] pt-4 text-xs text-[#949ba4]">
          <Link to="/status" className="text-[#00a8fc] hover:underline">
            View system health status
          </Link>
          <span>Discord Clone · V2</span>
        </footer>
      </div>
    </main>
  );
}
