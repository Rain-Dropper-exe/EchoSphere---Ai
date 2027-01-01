// client/src/stores/themeStore.ts
// Persisted UI preferences store for EchoSphere (theme: system/ink/paper, density: cozy/compact).
// Note: only harmless visual preferences are saved to localStorage — auth tokens stay memory-only.

import { create } from 'zustand';

export type ThemePreference = 'system' | 'ink' | 'paper';
export type ResolvedTheme = 'ink' | 'paper';
export type DensityPreference = 'cozy' | 'compact';

const THEME_STORAGE_KEY = 'echosphere.theme';
const DENSITY_STORAGE_KEY = 'echosphere.density';

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return 'ink';
  }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'paper' : 'ink';
}

function readStoredTheme(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (value === 'system' || value === 'ink' || value === 'paper') {
      return value;
    }
  } catch {
    // Storage may be unavailable in private contexts; fall back to OS preference.
  }
  return 'system';
}

function readStoredDensity(): DensityPreference {
  try {
    const value = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (value === 'cozy' || value === 'compact') {
      return value;
    }
  } catch {
    // Ignore storage errors.
  }
  return 'cozy';
}

function applyThemeToDocument(resolved: ResolvedTheme): void {
  document.documentElement.dataset.theme = resolved;
}

function applyDensityToDocument(density: DensityPreference): void {
  document.documentElement.dataset.density = density;
}

interface ThemeState {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  density: DensityPreference;
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
  setDensity: (density: DensityPreference) => void;
  syncSystemTheme: () => void;
}

const initialTheme = readStoredTheme();
const initialResolved = initialTheme === 'system' ? getSystemTheme() : initialTheme;
const initialDensity = readStoredDensity();

if (typeof document !== 'undefined') {
  applyThemeToDocument(initialResolved);
  applyDensityToDocument(initialDensity);
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: initialTheme,
  resolvedTheme: initialResolved,
  density: initialDensity,
  setTheme: (theme) => {
    const resolvedTheme = theme === 'system' ? getSystemTheme() : theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors.
    }
    applyThemeToDocument(resolvedTheme);
    set({ theme, resolvedTheme });
  },
  toggleTheme: () => {
    const next: ThemePreference = get().resolvedTheme === 'ink' ? 'paper' : 'ink';
    get().setTheme(next);
  },
  setDensity: (density) => {
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // Ignore storage errors.
    }
    applyDensityToDocument(density);
    set({ density });
  },
  syncSystemTheme: () => {
    if (get().theme !== 'system') {
      return;
    }
    const resolvedTheme = getSystemTheme();
    applyThemeToDocument(resolvedTheme);
    set({ resolvedTheme });
  },
}));
