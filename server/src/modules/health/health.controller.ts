// HTTP controller for GET /health and GET /ready probe endpoints.
// Controllers translate between Express (req/res) and service functions, and
// validate outgoing payloads against the shared Zod contract.

import { HealthResponseSchema, ReadyResponseSchema } from '@echosphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { getHealthStatus, getReadinessStatus } from './health.service.js';

const HTTP_OK = 200;
const HTTP_SERVICE_UNAVAILABLE = 503;

export function getHealth(_req: Request, res: Response): void {
  const payload = HealthResponseSchema.parse(getHealthStatus());
  res.status(HTTP_OK).json(payload);
}

export async function getReady(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = ReadyResponseSchema.parse(await getReadinessStatus());
    // Return 503 Service Unavailable when any dependency is down so orchestrators
    // (Docker, Kubernetes, load balancers) stop routing traffic to this instance.
    const statusCode = payload.status === 'ok' ? HTTP_OK : HTTP_SERVICE_UNAVAILABLE;
    res.status(statusCode).json(payload);
  } catch (err) {
    // Express 4 does not automatically catch rejected promises in async handlers,
    // so we forward unexpected errors to our central errorHandler via next(err).
    next(err);
  }
}
