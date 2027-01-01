// client/src/stores/authStore.ts
// Client-side authentication store powered by Zustand.
// Keeps the short-lived JWT access token strictly in memory (never localStorage/sessionStorage)
// so persistent browser storage cannot leak tokens to XSS attacks.

// Zustand is a minimal state-management library for React.
// We chose it over React Context because components subscribe to individual slices (fewer re-renders),
// and non-React modules like src/lib/api.ts can read/update state via useAuthStore.getState().
import { create } from 'zustand';
import type { UserPublic } from '@echosphere/shared';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';

interface AuthState {
  accessToken: string | null;
  user: UserPublic | null;
  status: AuthStatus;
  setSession: (accessToken: string, user: UserPublic) => void;
  setUser: (user: UserPublic) => void;
  clearSession: () => void;
  setStatus: (status: AuthStatus) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  // Start in 'initializing' so protected routes wait for silent cookie refresh on page load.
  status: 'initializing',
  setSession: (accessToken, user) =>
    set({
      accessToken,
      user,
      status: 'authenticated',
    }),
  setUser: (user) => set({ user }),
  clearSession: () =>
    set({
      accessToken: null,
      user: null,
      status: 'unauthenticated',
    }),
  setStatus: (status) => set({ status }),
}));
