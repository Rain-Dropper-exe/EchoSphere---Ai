// client/src/ui/Toast.tsx
// Themed notification toast container powered by sonner (Ink & Paper aware).

import { Toaster as SonnerToaster } from 'sonner';
import { useThemeStore } from '../stores/themeStore';

export function Toaster() {
  const resolvedTheme = useThemeStore((state) => state.resolvedTheme);
  return (
    <SonnerToaster
      theme={resolvedTheme === 'paper' ? 'light' : 'dark'}
      position="bottom-right"
      toastOptions={{
        style: {
          background: 'var(--es-surface-1)',
          color: 'var(--es-text)',
          border: '1px solid var(--es-border)',
          borderRadius: '12px',
          fontFamily: 'var(--font-sans)',
        },
      }}
    />
  );
}
