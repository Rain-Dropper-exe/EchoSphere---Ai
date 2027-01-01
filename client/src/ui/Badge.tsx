// client/src/ui/Badge.tsx
// Compact status/role/count pill component with semantic color variants.

import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BadgeVariant = 'default' | 'accent' | 'teal' | 'danger' | 'success' | 'outline';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  default: 'bg-surface-2 text-text-muted',
  accent: 'bg-accent-soft text-accent',
  teal: 'bg-accent-2-soft text-accent-2',
  danger: 'bg-danger-soft text-danger',
  success: 'bg-success-soft text-success',
  outline: 'border border-border text-text-muted',
};

export function Badge({ variant = 'default', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide',
        BADGE_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
