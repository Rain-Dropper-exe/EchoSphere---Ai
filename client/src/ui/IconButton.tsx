// client/src/ui/IconButton.tsx
// Accessible square/pill icon button for toolbars, top bar actions, and hover controls.

import type { ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  danger?: boolean;
  size?: 'sm' | 'md';
}

export function IconButton({
  label,
  active = false,
  danger = false,
  size = 'md',
  className,
  type = 'button',
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[10px] transition duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-7 w-7' : 'h-9 w-9',
        active
          ? 'bg-accent-soft text-accent'
          : danger
            ? 'text-text-muted hover:bg-danger-soft hover:text-danger'
            : 'text-text-muted hover:bg-surface-hover hover:text-text',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
