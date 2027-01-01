// client/src/ui/Textarea.tsx
// Multi-line textarea primitive sharing Input's surface tokens and focus styling.

import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from './cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid = false, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'min-h-[84px] w-full resize-y rounded-[10px] border bg-bg px-3 py-2 text-[15px] text-text placeholder:text-text-muted transition duration-150 ease-out focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-55',
        invalid ? 'border-danger focus:border-danger' : 'border-border',
        className,
      )}
      {...props}
    />
  );
});
