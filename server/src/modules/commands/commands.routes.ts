// Express router for the per-server slash command registry (/api/v1/servers/:serverId/commands).
// Bots and admins register command names; invoking `/name args` in chat emits `command.invoked`.

import {
  PERMISSIONS,
  RegisterSlashCommandRequestSchema,
  type ListSlashCommandsResponse,
  type SlashCommandResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission, requireServerMember } from '../../middleware/requireServer.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const HTTP_NO_CONTENT = 204;

export const serverCommandsRouter = Router({ mergeParams: true });
serverCommandsRouter.use(requireAuth, requireServerMember);

serverCommandsRouter.get('/', async (req, res, next) => {
  try {
    const rows = await prisma.slashCommand.findMany({
      where: { serverId: req.serverMembership!.serverId },
      orderBy: { name: 'asc' },
    });
    const body: ListSlashCommandsResponse = {
      commands: rows.map((c: {
        id: string;
        serverId: string;
        botTokenId: string | null;
        name: string;
        description: string;
        createdAt: Date;
      }) => ({
        id: c.id,
        serverId: c.serverId,
        botTokenId: c.botTokenId,
        name: c.name,
        description: c.description,
        createdAt: c.createdAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

serverCommandsRouter.post('/', requirePermission(PERMISSIONS.ManageWebhooks, 'ManageWebhooks'), async (req, res, next) => {
  try {
    const parsed = RegisterSlashCommandRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid slash command',
        ),
      );
      return;
    }

    const command = await prisma.slashCommand.upsert({
      where: {
        serverId_name: {
          serverId: req.serverMembership!.serverId,
          name: parsed.data.name,
        },
      },
      create: {
        id: createId(),
        serverId: req.serverMembership!.serverId,
        botTokenId: null,
        name: parsed.data.name,
        description: parsed.data.description,
      },
      update: {
        description: parsed.data.description,
      },
    });

    const body: SlashCommandResponse = {
      command: {
        id: command.id,
        serverId: command.serverId,
        botTokenId: command.botTokenId,
        name: command.name,
        description: command.description,
        createdAt: command.createdAt.toISOString(),
      },
    };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

serverCommandsRouter.delete('/:commandId', requirePermission(PERMISSIONS.ManageWebhooks, 'ManageWebhooks'), async (req, res, next) => {
  try {
    const deleted = await prisma.slashCommand.deleteMany({
      where: { id: req.params.commandId!, serverId: req.serverMembership!.serverId },
    });
    if (deleted.count === 0) {
      next(new AppError(HTTP_NOT_FOUND, 'COMMAND_NOT_FOUND', 'Slash command not found'));
      return;
    }
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
