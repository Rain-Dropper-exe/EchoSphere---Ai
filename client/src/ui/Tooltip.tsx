// client/src/ui/Tooltip.tsx
// Accessible tooltip primitive built on Radix Tooltip.

import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from './cn';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({
  className,
  sideOffset = 8,
  ...props
}: TooltipPrimitive.TooltipContentProps) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          'z-50 rounded-[8px] border border-border bg-surface-1 px-2.5 py-1.5 text-xs font-medium text-text shadow-elevated',
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}
