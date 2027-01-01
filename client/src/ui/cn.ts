// client/src/ui/cn.ts
// Small className helper combining clsx (conditional classes) with tailwind-merge
// (resolves conflicting Tailwind utilities so component overrides always win cleanly).

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
