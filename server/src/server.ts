// Process entry point that creates the HTTP server, attaches Socket.IO, and handles
// graceful shutdown on SIGTERM and SIGINT (stop accepting connections, close sockets,
// disconnect Redis & Prisma, then exit cleanly).

import http from 'node:http';
import { createApp } from './app.js';
import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { attachSocketServer } from './sockets/socketServer.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const app = createApp();
const httpServer = http.createServer(app);
const socketRuntime = attachSocketServer(httpServer);

httpServer.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Server listening');
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'Graceful shutdown started');

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out — forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  // unref() ensures this timer alone does not keep Node alive once cleanup finishes.
  forceExitTimer.unref();

  try {
    // 1. Stop accepting new HTTP connections and wait for in-flight requests to finish.
    await new Promise<void>((resolve, reject) => {
      httpServer.close((err) => (err ? reject(err) : resolve()));
    });
    logger.info('HTTP server closed');

    // 2. Stop Redis Stream consumer and close Socket.IO + Redis adapter clients.
    await socketRuntime.close();
    logger.info('Socket.IO server closed');

    // 3. Disconnect primary Redis client and Prisma ORM pool.
    await redis.quit().catch(() => redis.disconnect());
    await prisma.$disconnect();
    logger.info('Redis and Prisma disconnected — shutdown complete');

    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Error during graceful shutdown');
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
