// client/src/ui/Sheet.tsx
// Slide-over drawer (desktop right/left) and bottom sheet (mobile) built on Radix Dialog.

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from './cn';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export interface SheetContentProps extends DialogPrimitive.DialogContentProps {
  side?: 'right' | 'left' | 'bottom';
}

const SIDE_CLASSES = {
  right: 'inset-y-0 right-0 h-full w-full max-w-[340px] border-l',
  left: 'inset-y-0 left-0 h-full w-full max-w-[300px] border-r',
  bottom: 'inset-x-0 bottom-0 max-h-[85vh] w-full rounded-t-[18px] border-t',
} as const;

export function SheetContent({
  side = 'right',
  className,
  children,
  ...props
}: SheetContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[var(--es-scrim)] backdrop-blur-[1px]" />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 flex flex-col border-border bg-surface-1 p-5 text-text shadow-overlay outline-none overflow-y-auto',
          SIDE_CLASSES[side],
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label="Close panel"
          className="absolute right-3.5 top-3.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-text-muted transition hover:bg-surface-hover hover:text-text"
        >
          <X className="h-4 w-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function SheetTitle({ className, ...props }: DialogPrimitive.DialogTitleProps) {
  return (
    <DialogPrimitive.Title
      className={cn('font-display text-lg font-semibold text-text', className)}
      {...props}
    />
  );
}
