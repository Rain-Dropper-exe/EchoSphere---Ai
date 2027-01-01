// client/src/ui/Avatar.tsx
// User avatar built on Radix Avatar with fallback initials, presence dot, and speaking ring.

import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { cn } from './cn';

export interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  speaking?: boolean;
  rounded?: 'circle' | 'tile';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-7 w-7 text-[10px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-lg',
} as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const second = parts[1];
  if (first && second) {
    return `${first[0] ?? ''}${second[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function Avatar({
  src,
  name,
  size = 'md',
  online,
  speaking = false,
  rounded = 'circle',
  className,
}: AvatarProps) {
  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <AvatarPrimitive.Root
        className={cn(
          'inline-flex select-none items-center justify-center overflow-hidden bg-surface-2 font-display font-semibold text-text',
          rounded === 'circle' ? 'rounded-full' : 'rounded-[12px]',
          SIZE_CLASSES[size],
          speaking && 'es-speaking-ring',
        )}
      >
        {src && (
          <AvatarPrimitive.Image
            src={src}
            alt={name}
            className="h-full w-full object-cover"
          />
        )}
        <AvatarPrimitive.Fallback delayMs={150}>
          {getInitials(name)}
        </AvatarPrimitive.Fallback>
      </AvatarPrimitive.Root>

      {online !== undefined && (
        <span
          aria-label={online ? 'Online' : 'Offline'}
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface-1',
            online ? 'bg-success' : 'bg-text-muted/60',
          )}
        />
      )}
    </div>
  );
}
