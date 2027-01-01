// Express router for /api/v1/users endpoints.
// Exposes GET /api/v1/users/me (V2) and PATCH /api/v1/users/me/status (V7).

import {
  UpdateStatusRequestSchema,
  type ActivityType,
  type MeResponse,
  type UserStatusResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { getPublicProfileCard } from '../account/account.service.js';
import { getUserPublicById } from '../auth/auth.service.js';

const HTTP_BAD_REQUEST = 400;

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

usersRouter.get('/:userId/profile', requireAuth, async (req, res, next) => {
  try {
    const profile = await getPublicProfileCard(req.authUser!.id, req.params.userId!);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/me/status', requireAuth, async (req, res, next) => {
  try {
    const parsed = UpdateStatusRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid status update',
        ),
      );
      return;
    }

    const updated = await prisma.user.update({
      where: { id: req.authUser!.id },
      data: {
        ...(parsed.data.statusText !== undefined ? { statusText: parsed.data.statusText } : {}),
        ...(parsed.data.activityType !== undefined ? { activityType: parsed.data.activityType } : {}),
        ...(parsed.data.activityText !== undefined ? { activityText: parsed.data.activityText } : {}),
      },
      select: {
        statusText: true,
        activityType: true,
        activityText: true,
      },
    });

    const body: UserStatusResponse = {
      statusText: updated.statusText,
      activityType: updated.activityType as ActivityType | null,
      activityText: updated.activityText,
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});
