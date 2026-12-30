// Barrel entry point for the @discord/shared workspace package.
// Consumers import schemas and types from "@discord/shared" instead of reaching
// into internal file paths, keeping the public API contract clean and easy to refactor.

// In TypeScript with ESM ("type": "module" / NodeNext), relative imports MUST use
// the ".js" extension because Node resolves the compiled .js files at runtime.
export { ErrorResponseSchema, type ErrorResponse } from './schemas/errors.js';
export {
  ServiceCheckStatusSchema,
  HealthResponseSchema,
  ReadyResponseSchema,
  type ServiceCheckStatus,
  type HealthResponse,
  type ReadyResponse,
} from './schemas/health.js';
