// client/src/main.tsx
// Entry point for the React 19 application.
// Mounts the root <App /> component into the #root DOM element defined in index.html.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root not found in index.html');
}

// createRoot enables React 19 concurrent rendering features.
// StrictMode runs extra dev-only checks (like double-invoking effects) to catch subtle bugs early.
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
