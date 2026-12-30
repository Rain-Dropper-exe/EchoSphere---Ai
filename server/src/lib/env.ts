// Centralized environment variable loader and validator.
// Validates process.env once at startup using Zod so missing or malformed config
// fails fast with a clear error message instead of causing weird bugs later.

// dotenv reads key=value pairs from a local .env file into process.env when
// running outside Docker. Existing environment variables (like Docker's) win.
import 'dotenv/config';
import { z } from 'zod';

const DEFAULT_PORT = 3001;
const DEFAULT_CLIENT_ORIGIN = 'http://localhost:5173';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // z.coerce.number() converts the string "3001" from process.env into the number 3001.
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
  // .url() guarantees DATABASE_URL and REDIS_URL are valid connection URLs.
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CLIENT_ORIGIN: z.string().url().default(DEFAULT_CLIENT_ORIGIN),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // We use console.error here because pino (logger.ts) depends on env.LOG_LEVEL.
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
