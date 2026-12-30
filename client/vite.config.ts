// client/vite.config.ts
// Configuration for Vite, the frontend dev server and production bundler.
// Registers React + Tailwind v4 plugins and proxies API probe routes to the Express server in dev.

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// defineConfig gives TypeScript autocomplete and type checking for the Vite config object.
// Passing a function lets us read the current mode ('development', 'production') and load .env files.
export default defineConfig(({ mode }) => {
  // loadEnv reads .env files in client/ (including VITE_* variables).
  // Passing '' as the third arg also exposes non-prefixed vars if needed inside this config file.
  const env = loadEnv(mode, process.cwd(), '');

  // In Docker Compose this is set to http://server:3001; outside Docker it defaults to localhost.
  const proxyTarget = env.VITE_PROXY_TARGET || process.env.VITE_PROXY_TARGET || 'http://localhost:3001';

  return {
    plugins: [
      // Enables JSX compilation and React Fast Refresh (live edits without losing component state).
      react(),
      // Integrates Tailwind CSS v4 directly into Vite without needing postcss.config.js.
      tailwindcss(),
    ],
    server: {
      // Bind to 0.0.0.0 so Docker can forward port 5173 from the container to the host browser.
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      // Dev proxy forwards backend routes so browser requests stay same-origin.
      // Same-origin matters for V2 auth because the refresh token travels in an HttpOnly SameSite cookie.
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
        // Socket.IO upgrades HTTP requests to WebSockets under /socket.io, so ws: true is required.
        '/socket.io': {
          target: proxyTarget,
          changeOrigin: true,
          ws: true,
        },
        '/health': {
          target: proxyTarget,
          changeOrigin: true,
        },
        '/ready': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
