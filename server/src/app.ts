// Creates and configures the Express application without binding a network port.
// Exporting `createApp` separately from server.ts lets Vitest + supertest send
// HTTP requests directly against Express in memory without starting a real server.

// cors adds Cross-Origin Resource Sharing headers so the browser allows requests
// from our React dev server (different port/origin) to this API.
import cors from 'cors';
// Express is our Node.js HTTP web framework built around composable middleware.
import express from 'express';
// pino-http automatically logs each incoming HTTP request and response status/timing.
import { pinoHttp } from 'pino-http';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './modules/health/health.routes.js';

export function createApp(): express.Express {
  const app = express();

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );

  // Parse incoming application/json request bodies into req.body.
  app.use(express.json());

  // Attach structured HTTP request/response logging (quiet during automated tests).
  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  // Mount feature routers. Probe routes sit at root; /api/v1 routes begin in V2.
  app.use(healthRouter);

  // Order matters in Express: 404 runs after all routes, and errorHandler must be last.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
