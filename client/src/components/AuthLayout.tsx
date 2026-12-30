// client/src/components/AuthLayout.tsx
// Shared centered card layout for the Login and Register pages.
// Provides a consistent Discord-inspired dark theme shell so both auth forms look cohesive.

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export default function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#1e1f22] px-4 py-12 text-[#f2f3f5]">
      <div className="w-full max-w-md rounded-xl border border-[#3f4147] bg-[#2b2d31] p-7 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5865f2] text-base font-bold text-white shadow"
            aria-hidden="true"
          >
            DC
          </div>
          <h1 className="text-xl font-semibold text-[#f2f3f5]">{title}</h1>
          <p className="mt-1 text-sm text-[#949ba4]">{subtitle}</p>
        </div>

        {children}
      </div>

      <p className="mt-5 text-xs text-[#949ba4]">
        <Link to="/status" className="text-[#00a8fc] hover:underline">
          System status
        </Link>
      </p>
    </main>
  );
}
