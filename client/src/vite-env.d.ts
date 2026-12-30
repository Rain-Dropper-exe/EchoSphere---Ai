// client/src/vite-env.d.ts
// TypeScript ambient type declarations for Vite.
// Gives autocomplete and type safety for Vite client features and import.meta.env variables.

/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Optional base URL prepended to API requests (empty in dev when using the Vite proxy).
  readonly VITE_API_URL?: string;
  // Used by vite.config.ts to configure the dev proxy target.
  readonly VITE_PROXY_TARGET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
