// Shared health and readiness response schemas for the server's probe endpoints.
// Both the Express server (when building responses) and the React client (when
// reading responses) validate against these schemas so contract mismatches fail loudly.

import { z } from 'zod';

// z.enum restricts a value to a fixed list of allowed string literals.
export const ServiceCheckStatusSchema = z.enum(['ok', 'error']);

// Liveness response for GET /health: proves the Node.js HTTP process is alive.
export const HealthResponseSchema = z.object({
  // z.literal requires this exact value, narrowing the TS type to 'ok'.
  status: z.literal('ok'),
  service: z.literal('server'),
  // .datetime() checks that the string is a valid ISO-8601 UTC timestamp.
  timestamp: z.string().datetime(),
  // .nonnegative() guarantees uptimeSeconds is 0 or greater.
  uptimeSeconds: z.number().nonnegative(),
});

// Readiness response for GET /ready: proves external dependencies (Postgres, Redis)
// are reachable so Docker/Kubernetes knows whether the server can handle traffic.
export const ReadyResponseSchema = z.object({
  status: z.enum(['ok', 'not_ready']),
  checks: z.object({
    postgres: ServiceCheckStatusSchema,
    redis: ServiceCheckStatusSchema,
  }),
  timestamp: z.string().datetime(),
});

export type ServiceCheckStatus = z.infer<typeof ServiceCheckStatusSchema>;
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
export type ReadyResponse = z.infer<typeof ReadyResponseSchema>;
