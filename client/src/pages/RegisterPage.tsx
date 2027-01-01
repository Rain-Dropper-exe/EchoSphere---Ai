// client/src/pages/RegisterPage.tsx
// Account registration form validated against RegisterRequestSchema from @echosphere/shared.
// Calls POST /api/v1/auth/register, stores the returned access token in memory, and redirects home.

import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { APP_NAME, PASSWORD_MIN_LENGTH, RegisterRequestSchema } from '@echosphere/shared';
import AuthLayout from '../components/AuthLayout';
import OAuthButtons from '../components/OAuthButtons';
import { ApiError, registerApi } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

export default function RegisterPage() {
  const navigate = useNavigate();
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsed = RegisterRequestSchema.safeParse({ email, username, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check the fields above.');
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = await registerApi(parsed.data);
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
    <AuthLayout title="Create an account" subtitle={`Join ${APP_NAME} in seconds`}>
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
            htmlFor="register-email"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
          >
            Email
          </label>
          <input
            id="register-email"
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
            htmlFor="register-username"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
          >
            Username
          </label>
          <input
            id="register-username"
            type="text"
            autoComplete="username"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] placeholder-[#6d6f78] outline-none focus:border-[#5865f2]"
            placeholder="alex_dev"
          />
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
          >
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] placeholder-[#6d6f78] outline-none focus:border-[#5865f2]"
            placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full cursor-pointer rounded-md bg-[#5865f2] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Creating account…' : 'Create Account'}
        </button>
      </form>

      <OAuthButtons />

      <p className="mt-5 text-sm text-[#949ba4]">
        Already have an account?{' '}
        <Link to="/login" className="text-[#00a8fc] hover:underline">
          Log In
        </Link>
      </p>
    </AuthLayout>
  );
}
