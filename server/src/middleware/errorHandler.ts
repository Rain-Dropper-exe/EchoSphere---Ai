// Central Express error handling middleware and 404 fallback handler.
// Guarantees every error response across the API follows the shared
// { error: { code, message } } contract defined in @echosphere/shared.

import type { ErrorResponse } from '@echosphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { logger } from '../lib/logger.js';

const HTTP_NOT_FOUND = 404;
const HTTP_INTERNAL_SERVER_ERROR = 500;

// Custom error class for expected HTTP errors (e.g. 400 Bad Request, 404 Not Found).
// Unexpected errors without a statusCode are treated as 500 Internal Server Error.
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

// Mounted after all routes so any unmatched path returns a consistent 404 JSON body.
export function notFoundHandler(req: Request, res: Response): void {
  const body: ErrorResponse = {
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  };
  res.status(HTTP_NOT_FOUND).json(body);
}

// Express recognizes an error-handling middleware specifically by its 4 parameters:
// (err, req, res, next). Keep `_next` in the signature even though it is unused.
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const body: ErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  logger.error({ err, method: req.method, url: req.originalUrl }, 'Unhandled server error');

  const body: ErrorResponse = {
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
  };
  res.status(HTTP_INTERNAL_SERVER_ERROR).json(body);
}
