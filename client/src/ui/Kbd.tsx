// client/src/ui/Kbd.tsx
// Monospace keyboard shortcut keycap (e.g. Ctrl, K, Esc) used in command palette and tooltips.

import type { ReactNode } from 'react';
import { cn } from './cn';

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex min-w-[20px] items-center justify-center rounded-[6px] border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] font-medium text-text-muted',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
