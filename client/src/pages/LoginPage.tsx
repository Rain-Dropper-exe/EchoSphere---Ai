// client/src/pages/LoginPage.tsx
// Sign-in form validated against LoginRequestSchema from @echosphere/shared.
// Calls POST /api/v1/auth/login, stores the returned access token in memory via Zustand,
// and supports Google/GitHub OAuth plus oauth_failed feedback from callback redirects.

import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { APP_NAME, LoginRequestSchema } from '@echosphere/shared';
import AuthLayout from '../components/AuthLayout';
import OAuthButtons from '../components/OAuthButtons';
import { ApiError, loginApi } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(
    searchParams.get('error') === 'oauth_failed'
      ? 'OAuth sign-in failed. Please try again or use your email and password.'
      : null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsed = LoginRequestSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = await loginApi(parsed.data);
      setSession(auth.accessToken, auth.user);
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Welcome back!" subtitle={`Sign in to continue to ${APP_NAME}`}>
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-sm text-[#f27477]"
        >
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
          >
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] placeholder-[#6d6f78] outline-none focus:border-[#5865f2]"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] placeholder-[#6d6f78] outline-none focus:border-[#5865f2]"
            placeholder="••••••••"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full cursor-pointer rounded-md bg-[#5865f2] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Signing in…' : 'Log In'}
        </button>
      </form>

      <OAuthButtons />

      <p className="mt-5 text-sm text-[#949ba4]">
        Need an account?{' '}
        <Link to="/register" className="text-[#00a8fc] hover:underline">
          Register
        </Link>
      </p>
    </AuthLayout>
  );
}
