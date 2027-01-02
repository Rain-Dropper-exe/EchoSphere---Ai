// Centralized environment variable loader and validator.
// Validates process.env once at startup using Zod so missing or malformed config
// fails fast with a clear error message instead of causing weird bugs later.

// dotenv reads key=value pairs from a local .env file into process.env when
// running outside Docker. Existing environment variables (like Docker's) win.
import 'dotenv/config';
import { z } from 'zod';

const DEFAULT_PORT = 3001;
const DEFAULT_CLIENT_ORIGIN = 'http://localhost:5173';
const DEFAULT_JWT_ACCESS_EXPIRES_IN = '15m';
const DEFAULT_SERVER_URL = 'http://localhost:3001';
const MIN_JWT_SECRET_LENGTH = 32;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // z.coerce.number() converts the string "3001" from process.env into the number 3001.
  PORT: z.coerce.number().int().positive().default(DEFAULT_PORT),
  // .url() guarantees DATABASE_URL and REDIS_URL are valid connection URLs.
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CLIENT_ORIGIN: z.string().url().default(DEFAULT_CLIENT_ORIGIN),
  SERVER_URL: z.string().url().default(DEFAULT_SERVER_URL),

  // Secret used to sign short-lived HS256 JWT access tokens.
  // Enforce at least 32 characters in all environments to prevent weak secrets.
  JWT_ACCESS_SECRET: z
    .string()
    .min(MIN_JWT_SECRET_LENGTH, `JWT_ACCESS_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`),
  JWT_ACCESS_EXPIRES_IN: z.string().default(DEFAULT_JWT_ACCESS_EXPIRES_IN),

  // Optional Google OAuth 2.0 credentials. Routes return 501 when unset ("needs keys").
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().url().optional(),

  // Optional GitHub OAuth 2.0 credentials. Routes return 501 when unset ("needs keys").
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  GITHUB_CALLBACK_URL: z.string().url().optional(),

  // V4: Enable Socket.IO Redis adapter for sharing rooms across multiple server instances.
  // Toggle to "false" for the V4 break-it exercise with two server containers.
  SOCKET_REDIS_ADAPTER: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  // V5: S3-compatible object storage (MinIO locally, AWS S3 in Phase 3).
  // Defaults allow unit tests to boot cleanly without needing a running MinIO container.
  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_PUBLIC_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_ACCESS_KEY: z.string().default('minioadmin'),
  S3_SECRET_KEY: z.string().default('minioadmin'),
  S3_BUCKET: z.string().default('echosphere-uploads'),
  S3_REGION: z.string().default('us-east-1'),

  // V6: Optional Tenor API key for server-side GIF search proxy ("needs keys" when unset).
  TENOR_API_KEY: z.string().optional(),

  // V7: Standalone mediasoup SFU service connection settings.
  MEDIA_SERVICE_URL: z.string().url().default('http://localhost:4000'),
  MEDIA_INTERNAL_SECRET: z.string().min(16).default('dev_internal_media_secret_change_me'),

  // P2: SMTP email settings (Mailpit captures all emails locally on port 1025/8025).
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_FROM: z.string().default('noreply@echosphere.local'),

  // F3: AES-256-GCM key used to encrypt TOTP secrets at rest in PostgreSQL.
  // Override with a strong 32-byte hex/base64 secret in production.
  TOTP_ENCRYPTION_KEY: z
    .string()
    .min(32, 'TOTP_ENCRYPTION_KEY must be at least 32 characters')
    .default('dev_totp_encryption_key_change_me_32bytes!'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // We use console.error here because pino (logger.ts) depends on env.LOG_LEVEL.
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
