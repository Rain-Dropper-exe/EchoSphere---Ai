// Vitest configuration for the backend server package.
// Vitest is a fast, ESM-native TypeScript test runner chosen over Jest because it
// handles ESM imports and TypeScript out of the box with minimal configuration.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Run tests in Node.js (not a simulated browser DOM) since this is an API server.
    environment: 'node',
    // Look for test files anywhere under src/__tests__ or ending in .test.ts.
    include: ['src/**/*.test.ts'],
    // Explicitly import `describe`, `it`, `expect` instead of relying on globals.
    globals: false,
    // Generous timeout avoids cold-start parallel import flakes on Windows.
    testTimeout: 15000,
  },
});
