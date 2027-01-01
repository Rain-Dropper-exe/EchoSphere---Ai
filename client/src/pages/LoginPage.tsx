// client/src/pages/LoginPage.tsx
// Sign-in form supporting email/password, OAuth, and step-two TOTP 2FA verification.

import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { APP_NAME, LoginRequestSchema } from '@echosphere/shared';
import AuthLayout from '../components/AuthLayout';
import OAuthButtons from '../components/OAuthButtons';
import { ApiError, loginApi } from '../lib/api';
import { verifyTwoFactorLoginApi } from '../lib/p2Api';
import { useAuthStore } from '../stores/authStore';
import { Button, Input } from '../ui';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const status = useAuthStore((state) => state.status);
  const setSession = useAuthStore((state) => state.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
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
      const result = await loginApi(parsed.data);
      if ('requires2FA' in result) {
        setChallengeToken(result.challengeToken);
        return;
      }
      setSession(result.accessToken, result.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to reach the server. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify2FA = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challengeToken) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const auth = await verifyTwoFactorLoginApi({
        challengeToken,
        code: totpCode.trim(),
      });
      setSession(auth.accessToken, auth.user);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (challengeToken) {
    return (
      <AuthLayout
        title="Two-factor check"
        subtitle="Enter the 6-digit code from your authenticator app or a recovery code"
      >
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-[10px] border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger"
          >
            {error}
          </div>
        )}
        <form onSubmit={(e) => void handleVerify2FA(e)} className="space-y-4">
          <div>
            <label
              htmlFor="totp-code"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-muted"
            >
              Verification Code
            </label>
            <Input
              id="totp-code"
              type="text"
              autoFocus
              autoComplete="one-time-code"
              required
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="123456"
              className="font-mono tracking-widest"
            />
          </div>
          <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
            {isSubmitting ? 'Verifying…' : 'Verify & Sign In'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setChallengeToken(null);
              setTotpCode('');
              setError(null);
            }}
          >
            Back to login
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Welcome back!" subtitle={`Sign in to continue to ${APP_NAME}`}>
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[10px] border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-muted"
          >
            Email
          </label>
          <Input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-text-muted"
          >
            Password
          </label>
          <Input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>

        <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
          {isSubmitting ? 'Signing in…' : 'Log In'}
        </Button>
      </form>

      <OAuthButtons />

      <p className="mt-5 text-sm text-text-muted">
        Need an account?{' '}
        <Link to="/register" className="text-accent-2 hover:underline">
          Register
        </Link>
      </p>
    </AuthLayout>
  );
}
