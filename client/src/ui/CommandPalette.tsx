// client/src/ui/CommandPalette.tsx
// Keyboard-first command palette primitive powered by cmdk inside a Radix Dialog.

import { Command } from 'cmdk';
import type { ReactNode } from 'react';
import { cn } from './cn';
import { Dialog, DialogContent, DialogTitle } from './Dialog';

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  placeholder?: string;
  children: ReactNode;
}

export function CommandPalette({
  open,
  onOpenChange,
  title = 'Command Palette',
  placeholder = 'Jump to a space, room, person, or action…',
  children,
}: CommandPaletteProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-xl p-0 overflow-hidden">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <Command
          className="flex w-full flex-col bg-surface-1 text-text"
          label={title}
        >
          <div className="border-b border-border px-4 py-3">
            <Command.Input
              placeholder={placeholder}
              className="w-full bg-transparent text-[15px] text-text placeholder:text-text-muted outline-none"
            />
          </div>
          <Command.List className="max-h-[360px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-sm text-text-muted">
              No matching spaces, rooms, or actions.
            </Command.Empty>
            {children}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function CommandGroup({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  return (
    <Command.Group
      heading={heading}
      className="mb-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-text-muted"
    >
      {children}
    </Command.Group>
  );
}

export function CommandItem({
  className,
  onSelect,
  value,
  children,
}: {
  className?: string;
  value?: string;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className={cn(
        'flex cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-sm text-text outline-none data-[selected=true]:bg-surface-hover',
        className,
      )}
    >
      {children}
    </Command.Item>
  );
}
