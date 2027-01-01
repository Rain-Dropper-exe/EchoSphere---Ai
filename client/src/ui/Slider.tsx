// client/src/ui/Slider.tsx
// Accessible range slider built on Radix Slider.

import * as SliderPrimitive from '@radix-ui/react-slider';
import { cn } from './cn';

export interface SliderProps {
  value?: number[];
  defaultValue?: number[];
  min?: number;
  max?: number;
  step?: number;
  onValueChange?: (value: number[]) => void;
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
}

export function Slider({ className, ...props }: SliderProps) {
  return (
    <SliderPrimitive.Root
      className={cn('relative flex w-full touch-none select-none items-center py-2', className)}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-surface-2">
        <SliderPrimitive.Range className="absolute h-full bg-accent" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block h-4 w-4 cursor-pointer rounded-full border-2 border-accent bg-bg shadow-soft transition-transform hover:scale-110 disabled:opacity-50" />
    </SliderPrimitive.Root>
  );
}
