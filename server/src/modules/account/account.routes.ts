// Express router for P2 account, profile, session, preferences, and 2FA endpoints (/api/v1/account).

import {
  ChangeEmailRequestSchema,
  ChangePasswordRequestSchema,
  DeleteAccountRequestSchema,
  ForgotPasswordRequestSchema,
  ProfileUpdateRequestSchema,
  ResetPasswordRequestSchema,
  TwoFactorCodeRequestSchema,
  TwoFactorDisableRequestSchema,
  UpdatePreferencesRequestSchema,
  VerifyEmailTokenRequestSchema,
} from '@echosphere/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import {
  changePassword,
  deleteAccount,
  disableTwoFactor,
  enableTwoFactor,
  getOwnProfile,
  getPreferences,
  listSessions,
  requestEmailChange,
  requestPasswordReset,
  resetPasswordWithToken,
  revokeOtherSessions,
  revokeSession,
  setupTwoFactor,
  updateOwnProfile,
  updatePreferences,
  verifyEmailToken,
} from './account.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NO_CONTENT = 204;

export const accountRouter = Router();

// Public email-verification & password-reset endpoints
accountRouter.post('/email/verify', async (req, res, next) => {
  try {
    const parsed = VerifyEmailTokenRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Valid token is required'));
      return;
    }
    await verifyEmailToken(parsed.data.token);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/password/forgot', async (req, res, next) => {
  try {
    const parsed = ForgotPasswordRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Valid email is required'));
      return;
    }
    await requestPasswordReset(parsed.data.email);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/password/reset', async (req, res, next) => {
  try {
    const parsed = ResetPasswordRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid reset payload',
        ),
      );
      return;
    }
    await resetPasswordWithToken(parsed.data.token, parsed.data.newPassword);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

// Authenticated account endpoints
accountRouter.use(requireAuth);

accountRouter.get('/profile', async (req, res, next) => {
  try {
    const profile = await getOwnProfile(req.authUser!.id);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

accountRouter.patch('/profile', async (req, res, next) => {
  try {
    const parsed = ProfileUpdateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid profile update',
        ),
      );
      return;
    }
    const profile = await updateOwnProfile(req.authUser!.id, parsed.data);
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/email', async (req, res, next) => {
  try {
    const parsed = ChangeEmailRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Valid email and password required'));
      return;
    }
    await requestEmailChange(req.authUser!.id, parsed.data.newEmail, parsed.data.password);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/password', async (req, res, next) => {
  try {
    const parsed = ChangePasswordRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid password change payload',
        ),
      );
      return;
    }
    await changePassword(req.authUser!.id, parsed.data.currentPassword, parsed.data.newPassword);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.get('/sessions', async (req, res, next) => {
  try {
    res.json(await listSessions(req.authUser!.id));
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/sessions/revoke-others', async (req, res, next) => {
  try {
    await revokeOtherSessions(req.authUser!.id);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.delete('/sessions/:sessionId', async (req, res, next) => {
  try {
    await revokeSession(req.authUser!.id, req.params.sessionId!);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.delete('/', async (req, res, next) => {
  try {
    const parsed = DeleteAccountRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid delete account payload'));
      return;
    }
    await deleteAccount(req.authUser!.id, parsed.data.password);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

accountRouter.get('/preferences', async (req, res, next) => {
  try {
    res.json({ preferences: await getPreferences(req.authUser!.id) });
  } catch (err) {
    next(err);
  }
});

accountRouter.patch('/preferences', async (req, res, next) => {
  try {
    const parsed = UpdatePreferencesRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid preferences payload'));
      return;
    }
    const preferences = await updatePreferences(req.authUser!.id, parsed.data);
    res.json({ preferences });
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/2fa/setup', async (req, res, next) => {
  try {
    res.json(await setupTwoFactor(req.authUser!.id));
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/2fa/enable', async (req, res, next) => {
  try {
    const parsed = TwoFactorCodeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Valid 6-digit code required'));
      return;
    }
    res.json(await enableTwoFactor(req.authUser!.id, parsed.data.code));
  } catch (err) {
    next(err);
  }
});

accountRouter.post('/2fa/disable', async (req, res, next) => {
  try {
    const parsed = TwoFactorDisableRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid disable 2FA payload'));
      return;
    }
    await disableTwoFactor(req.authUser!.id, parsed.data);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
