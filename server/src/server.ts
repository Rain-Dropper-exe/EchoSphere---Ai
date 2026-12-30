// Process entry point that starts the Express HTTP server and listens on env.PORT.
// Kept separate from app.ts so tests can import createApp() without opening a TCP port.

import { createApp } from './app.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';

const app = createApp();

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Server listening');
});
