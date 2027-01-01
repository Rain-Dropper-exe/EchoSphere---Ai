// client/src/ui/Input.tsx
// Single-line text input styled with EchoSphere's warm Ink/Paper surface tokens.

import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from './cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid = false, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'h-10 w-full rounded-[10px] border bg-bg px-3 text-[15px] text-text placeholder:text-text-muted transition duration-150 ease-out focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-55',
        invalid ? 'border-danger focus:border-danger' : 'border-border',
        className,
      )}
      {...props}
    />
  );
});
