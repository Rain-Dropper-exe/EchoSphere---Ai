// Singleton Prisma ORM client for talking to PostgreSQL.
// Creating one shared PrismaClient instance avoids exhausting PostgreSQL's
// connection pool during hot reloads in development.

import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

// Store the client on globalThis in dev so `tsx watch` reloads reuse the connection.
const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Log warnings and errors always; add query logs only when debugging locally.
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
