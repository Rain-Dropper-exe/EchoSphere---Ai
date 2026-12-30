// Environment validation for the standalone mediasoup SFU media service.
// UDP port range and announced IP are configured through env so the same container
// works on localhost Docker Compose and cloud VMs / Kubernetes later.

import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MEDIASOUP_LISTEN_IP: z.string().default('0.0.0.0'),
  MEDIASOUP_ANNOUNCED_IP: z.string().default('127.0.0.1'),
  MEDIASOUP_MIN_PORT: z.coerce.number().int().positive().default(40000),
  MEDIASOUP_MAX_PORT: z.coerce.number().int().positive().default(40100),
  // Shared internal secret ensuring only the main API server can call media endpoints.
  MEDIA_INTERNAL_SECRET: z.string().min(16).default('dev_internal_media_secret_change_me'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid media service environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const mediaEnv = parsed.data;
