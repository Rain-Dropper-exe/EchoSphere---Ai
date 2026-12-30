// Express router for /api/v1/users endpoints.
// V2 exposes GET /api/v1/users/me behind requireAuth so clients can fetch the
// currently signed-in user's public profile.

import type { MeResponse } from '@discord/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { getUserPublicById } from '../auth/auth.service.js';

export const usersRouter = Router();

usersRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const user = await getUserPublicById(userId);
    const body: MeResponse = { user };
    res.json(body);
  } catch (err) {
    next(err);
  }
});
