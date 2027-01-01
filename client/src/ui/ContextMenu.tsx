// client/src/ui/ContextMenu.tsx
// Right-click context menu built on Radix ContextMenu (used on message rows).

import * as ContextMenuPrimitive from '@radix-ui/react-context-menu';
import { cn } from './cn';

export const ContextMenu = ContextMenuPrimitive.Root;
export const ContextMenuTrigger = ContextMenuPrimitive.Trigger;
export const ContextMenuSeparator = ({
  className,
  ...props
}: ContextMenuPrimitive.ContextMenuSeparatorProps) => (
  <ContextMenuPrimitive.Separator
    className={cn('my-1 h-px bg-border', className)}
    {...props}
  />
);

export function ContextMenuContent({
  className,
  ...props
}: ContextMenuPrimitive.ContextMenuContentProps) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.Content
        className={cn(
          'z-50 min-w-[190px] rounded-[12px] border border-border bg-surface-1 p-1.5 text-text shadow-elevated outline-none',
          className,
        )}
        {...props}
      />
    </ContextMenuPrimitive.Portal>
  );
}

export function ContextMenuItem({
  className,
  danger = false,
  ...props
}: ContextMenuPrimitive.ContextMenuItemProps & { danger?: boolean }) {
  return (
    <ContextMenuPrimitive.Item
      className={cn(
        'flex cursor-pointer select-none items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-sm outline-none transition data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
        danger
          ? 'text-danger data-[highlighted]:bg-danger-soft'
          : 'text-text data-[highlighted]:bg-surface-hover',
        className,
      )}
      {...props}
    />
  );
}
