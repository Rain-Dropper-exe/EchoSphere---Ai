// client/src/ui/Skeleton.tsx
// Soft pulsing loading placeholder respecting Ink/Paper surfaces and prefers-reduced-motion.

import { cn } from './cn';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-[10px] bg-surface-2', className)}
    />
  );
}
