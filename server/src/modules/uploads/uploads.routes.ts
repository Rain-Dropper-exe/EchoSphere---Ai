// Express routers for presigned file uploads (/api/v1/uploads) and
// presigned attachment downloads (/api/v1/attachments/:attachmentId/download).

import {
  ConfirmUploadRequestSchema,
  PRESIGN_EXPIRES_IN_SECONDS,
  PresignUploadRequestSchema,
  type ConfirmUploadResponse,
  type DownloadUrlResponse,
  type PresignUploadResponse,
} from '@discord/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import {
  buildObjectKey,
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
} from '../../lib/s3.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { getMembershipOrThrow } from '../../middleware/requireServer.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;

export const uploadsRouter = Router();
uploadsRouter.use(requireAuth);

uploadsRouter.post('/presign', async (req, res, next) => {
  try {
    const parsed = PresignUploadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid upload request',
        ),
      );
      return;
    }

    if (parsed.data.purpose === 'attachment' && parsed.data.channelId) {
      const channel = await prisma.channel.findUnique({
        where: { id: parsed.data.channelId },
        select: { serverId: true },
      });
      if (!channel) {
        next(new AppError(HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Channel not found'));
        return;
      }
      await getMembershipOrThrow(channel.serverId, req.authUser!.id);
    }

    const objectKey = buildObjectKey(
      parsed.data.purpose,
      req.authUser!.id,
      createId(),
      parsed.data.filename,
    );
    const uploadUrl = await createPresignedUploadUrl(
      objectKey,
      parsed.data.contentType,
      parsed.data.sizeBytes,
    );

    const body: PresignUploadResponse = {
      uploadUrl,
      objectKey,
      expiresIn: PRESIGN_EXPIRES_IN_SECONDS,
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

uploadsRouter.post('/confirm', async (req, res, next) => {
  try {
    const parsed = ConfirmUploadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid upload confirmation',
        ),
      );
      return;
    }

    // Ensure the confirmed objectKey belongs to this user's upload prefix.
    const expectedPrefix =
      parsed.data.purpose === 'avatar'
        ? `avatars/${req.authUser!.id}/`
        : `attachments/${req.authUser!.id}/`;
    if (!parsed.data.objectKey.startsWith(expectedPrefix)) {
      next(new AppError(HTTP_BAD_REQUEST, 'INVALID_OBJECT_KEY', 'Object key does not match user'));
      return;
    }

    const downloadUrl = await createPresignedDownloadUrl(parsed.data.objectKey);

    if (parsed.data.purpose === 'avatar') {
      await prisma.user.update({
        where: { id: req.authUser!.id },
        data: { avatarKey: parsed.data.objectKey },
      });
      const body: ConfirmUploadResponse = { avatarUrl: downloadUrl };
      res.status(HTTP_CREATED).json(body);
      return;
    }

    const attachment = await prisma.attachment.create({
      data: {
        id: createId(),
        messageId: parsed.data.messageId ?? null,
        objectKey: parsed.data.objectKey,
        uploaderId: req.authUser!.id,
        url: parsed.data.objectKey,
        filename: parsed.data.filename,
        contentType: parsed.data.contentType,
        sizeBytes: parsed.data.sizeBytes,
      },
    });

    const body: ConfirmUploadResponse = {
      attachment: {
        id: attachment.id,
        messageId: attachment.messageId,
        filename: attachment.filename,
        contentType: attachment.contentType,
        sizeBytes: attachment.sizeBytes,
        downloadUrl,
        createdAt: attachment.createdAt.toISOString(),
      },
    };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

export const attachmentsRouter = Router();
attachmentsRouter.use(requireAuth);

attachmentsRouter.get('/:attachmentId/download', async (req, res, next) => {
  try {
    const attachment = await prisma.attachment.findUnique({
      where: { id: req.params.attachmentId! },
      include: {
        message: {
          include: { channel: { select: { serverId: true } } },
        },
      },
    });

    if (!attachment || !attachment.objectKey) {
      next(new AppError(HTTP_NOT_FOUND, 'ATTACHMENT_NOT_FOUND', 'Attachment not found'));
      return;
    }

    if (attachment.message) {
      await getMembershipOrThrow(attachment.message.channel.serverId, req.authUser!.id);
    }

    const downloadUrl = await createPresignedDownloadUrl(attachment.objectKey);
    const body: DownloadUrlResponse = {
      downloadUrl,
      expiresIn: PRESIGN_EXPIRES_IN_SECONDS,
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});
