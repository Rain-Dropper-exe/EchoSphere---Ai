// client/src/components/ProtectedRoute.tsx
// Route guard that blocks unauthenticated users from viewing protected pages.
// Waits for the initial silent refresh cookie check to finish before redirecting to /login.

// React Router is our client-side routing library.
// Navigate performs declarative redirects and Outlet renders whichever nested child route matched.
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';

export default function ProtectedRoute() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'initializing') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#1e1f22] text-[#f2f3f5]">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-8 w-8 animate-spin rounded-full border-2 border-[#3f4147] border-t-[#5865f2]"
            aria-hidden="true"
          />
          <p className="text-sm text-[#949ba4]">Restoring your session…</p>
        </div>
      </main>
    );
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
