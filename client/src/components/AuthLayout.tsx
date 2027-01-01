// client/src/components/AuthLayout.tsx
// Shared centered card layout for EchoSphere sign-in and registration pages.
// Automatically adapts to Ink (dark) and Paper (light) themes via CSS design tokens.

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { APP_NAME } from '@echosphere/shared';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export default function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-12 text-text">
      <div className="w-full max-w-md rounded-[16px] border border-border bg-surface-1 p-7 shadow-elevated">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-[14px] bg-accent font-display text-base font-bold text-accent-ink shadow-soft"
            aria-hidden="true"
          >
            ES
          </div>
          <h1 className="font-display text-2xl font-bold text-text">{title}</h1>
          <p className="mt-1 text-sm text-text-muted">{subtitle}</p>
        </div>

        {children}
      </div>

      <p className="mt-5 flex items-center gap-3 text-xs text-text-muted">
        <span>{APP_NAME}</span>
        <span aria-hidden="true">·</span>
        <Link to="/status" className="text-accent-2 hover:underline">
          System status
        </Link>
      </p>
    </main>
  );
}
