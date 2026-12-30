// eslint.config.js
// Root ESLint 9 "flat config" shared across all workspaces (server, client, packages/shared).
// Flat config replaces legacy .eslintrc.* files with a plain JS array of config objects.

import { createRequire } from 'node:module';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

// pnpm isolates each workspace's node_modules (it does not hoist everything to root).
// createRequire anchored at client/package.json lets root ESLint load React plugins
// that are intentionally installed only in client/devDependencies.
const requireFromClient = createRequire(new URL('./client/package.json', import.meta.url));

function loadClientPlugin(name) {
  try {
    return requireFromClient(name);
  } catch {
    return null;
  }
}

const reactHooks = loadClientPlugin('eslint-plugin-react-hooks');
const reactRefresh = loadClientPlugin('eslint-plugin-react-refresh');

const clientConfigs = [];

if (reactHooks) {
  clientConfigs.push({
    // Scope React hook rules strictly to the client workspace.
    files: ['client/src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: reactHooks.configs.recommended.rules,
  });
}

if (reactRefresh) {
  clientConfigs.push({
    // Warns when a file exports something that breaks Vite React Fast Refresh (HMR).
    files: ['client/src/**/*.{ts,tsx}'],
    plugins: {
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  });
}

export default tseslint.config(
  // ignores: directories ESLint should skip entirely (build outputs, deps, generated files).
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', 'server/prisma/migrations/**'],
  },

  // Base recommended JavaScript rules from the ESLint team.
  js.configs.recommended,

  // Recommended TypeScript parser and rules across all TS/TSX files.
  ...tseslint.configs.recommended,

  // Project-wide overrides for all TypeScript files.
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      // Allow intentionally unused variables/args prefixed with `_` (common in Express middleware).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },

  // React-specific rules applied only inside client/src.
  ...clientConfigs,

  // Must come LAST: disables ESLint formatting rules that conflict with Prettier.
  eslintConfigPrettier,
);
