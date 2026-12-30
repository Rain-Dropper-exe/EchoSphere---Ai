// Express router registering the health and readiness probe routes.
// Probe routes live at the server root (/health, /ready) rather than under /api/v1
// because Docker and Kubernetes probes conventionally target root paths.

import { Router } from 'express';
import { getHealth, getReady } from './health.controller.js';

// Express Router groups related routes into a modular, mountable middleware unit.
export const healthRouter = Router();

healthRouter.get('/health', getHealth);
healthRouter.get('/ready', getReady);
