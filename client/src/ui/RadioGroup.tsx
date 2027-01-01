// client/src/ui/RadioGroup.tsx
// Accessible radio group built on Radix RadioGroup.

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { cn } from './cn';

export const RadioGroup = RadioGroupPrimitive.Root;

export function RadioGroupItem({
  className,
  ...props
}: RadioGroupPrimitive.RadioGroupItemProps) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        'inline-flex h-4.5 w-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-bg transition data-[state=checked]:border-accent disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="h-2.5 w-2.5 rounded-full bg-accent" />
    </RadioGroupPrimitive.Item>
  );
}
