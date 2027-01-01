// Express routers for channel message routes (/api/v1/channels/:channelId/messages)
// and direct message mutations (/api/v1/messages/:messageId).
// Bot tokens are checked for `read:messages` and `send:messages` scopes.

import {
  EditMessageRequestSchema,
  ListMessagesQuerySchema,
  SendMessageRequestSchema,
  type MessageResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth, requireBotScope } from '../../middleware/requireAuth.js';
import {
  deleteMessage,
  editMessage,
  listMessages,
  sendMessage,
} from './messages.service.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const channelMessagesRouter = Router({ mergeParams: true });
channelMessagesRouter.use(requireAuth);

channelMessagesRouter.get('/', requireBotScope('read:messages'), async (req, res, next) => {
  try {
    const parsed = ListMessagesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid pagination query',
        ),
      );
      return;
    }
    const result = await listMessages(req.params.channelId!, req.authUser!.id, parsed.data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

channelMessagesRouter.post('/', requireBotScope('send:messages'), async (req, res, next) => {
  try {
    const parsed = SendMessageRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid message payload',
        ),
      );
      return;
    }
    const message = await sendMessage(req.params.channelId!, req.authUser!.id, parsed.data);
    const body: MessageResponse = { message };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

export const messagesRouter = Router();
messagesRouter.use(requireAuth);

messagesRouter.patch('/:messageId', async (req, res, next) => {
  try {
    const parsed = EditMessageRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid message content',
        ),
      );
      return;
    }
    const message = await editMessage(req.params.messageId!, req.authUser!.id, parsed.data);
    const body: MessageResponse = { message };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

messagesRouter.delete('/:messageId', async (req, res, next) => {
  try {
    await deleteMessage(req.params.messageId!, req.authUser!.id);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
