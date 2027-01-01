// client/src/main.tsx
// Entry point for the EchoSphere React 19 application.
// Bundles self-hosted @fontsource fonts (no external requests) and mounts <App />.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Self-hosted fonts bundled into dist/ so typography works offline and avoids third-party CDNs.
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/bricolage-grotesque/500.css';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';

import './index.css';
import App from './App';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root not found in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
