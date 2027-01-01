// Express router for direct messages and group DMs (/api/v1/dms).
// DMs reuse the existing Channel and Message models (with serverId = null and ChannelMember rows).
// P3 adds mute/hide/reopen, group DM rename, add/remove/leave (max 10), and owner transfer.

import {
  AddDmMemberRequestSchema,
  CreateDmRequestSchema,
  DmSettingsUpdateRequestSchema,
  GROUP_DM_MAX_MEMBERS,
  TransferDmOwnerRequestSchema,
  type DmChannelResponse,
  type DmChannelType,
  type ListDmsResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { checkCanDmUser } from './privacy.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

// Returns true if either user has blocked the other in Friendship.
export async function areUsersBlocked(userA: string, userB: string): Promise<boolean> {
  const block = await prisma.friendship.findFirst({
    where: {
      status: 'BLOCKED',
      OR: [
        { requesterId: userA, addresseeId: userB },
        { requesterId: userB, addresseeId: userA },
      ],
    },
    select: { id: true },
  });
  return block !== null;
}

export const dmsRouter = Router();
dmsRouter.use(requireAuth);

dmsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const memberships = await prisma.channelMember.findMany({
      where: { userId, hidden: false },
      include: {
        channel: {
          include: {
            channelMembers: {
              include: {
                user: { select: { id: true, username: true, isBot: true } },
              },
            },
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });

    const body: ListDmsResponse = {
      dms: memberships.map((m) => ({
        id: m.channel.id,
        type: m.channel.type as DmChannelType,
        name: m.channel.name,
        participants: m.channel.channelMembers.map((cm) => ({
          userId: cm.userId,
          username: cm.user.username,
          isBot: cm.user.isBot,
        })),
        createdAt: m.channel.createdAt.toISOString(),
      })),
    };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

dmsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateDmRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid DM request',
        ),
      );
      return;
    }

    const userId = req.authUser!.id;
    const uniqueRecipients = Array.from(
      new Set(parsed.data.recipientUserIds.filter((id) => id !== userId)),
    );
    if (uniqueRecipients.length === 0) {
      next(new AppError(HTTP_BAD_REQUEST, 'INVALID_RECIPIENTS', 'Select at least one other user'));
      return;
    }
    if (uniqueRecipients.length + 1 > GROUP_DM_MAX_MEMBERS) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'GROUP_DM_FULL',
          `Group DMs support at most ${GROUP_DM_MAX_MEMBERS} members`,
        ),
      );
      return;
    }

    // Enforce block & whoCanDm privacy rules before creating a DM channel.
    for (const recipientId of uniqueRecipients) {
      const targetUser = await prisma.user.findUnique({
        where: { id: recipientId },
        select: { whoCanDm: true },
      });
      const check = await checkCanDmUser(userId, recipientId, targetUser?.whoCanDm ?? 'everyone');
      if (!check.allowed) {
        next(new AppError(HTTP_FORBIDDEN, check.code ?? 'FORBIDDEN', check.message ?? 'Cannot DM user'));
        return;
      }
    }

    const participantIds = [userId, ...uniqueRecipients];
    const type: DmChannelType = participantIds.length === 2 ? 'DM' : 'GROUP_DM';
    const channelId = createId();
    const channelName = parsed.data.name ?? (type === 'DM' ? 'dm' : 'group-dm');

    const created = await prisma.channel.create({
      data: {
        id: channelId,
        serverId: null,
        ownerId: type === 'GROUP_DM' ? userId : null,
        name: channelName,
        type,
        position: 0,
        channelMembers: {
          create: participantIds.map((pid) => ({ userId: pid })),
        },
      },
      include: {
        channelMembers: {
          include: {
            user: { select: { id: true, username: true, isBot: true } },
          },
        },
      },
    });

    const body: DmChannelResponse = {
      channel: {
        id: created.id,
        type: created.type as DmChannelType,
        name: created.name,
        participants: created.channelMembers.map((cm) => ({
          userId: cm.userId,
          username: cm.user.username,
          isBot: cm.user.isBot,
        })),
        createdAt: created.createdAt.toISOString(),
      },
    };
    res.status(HTTP_CREATED).json(body);
  } catch (err) {
    next(err);
  }
});

dmsRouter.patch('/:channelId', async (req, res, next) => {
  try {
    const parsed = DmSettingsUpdateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid DM settings update'));
      return;
    }

    const channelId = req.params.channelId!;
    const userId = req.authUser!.id;
    const membership = await prisma.channelMember.findUnique({
      where: { channelId_userId: { channelId, userId } },
      include: { channel: true },
    });
    if (!membership || membership.channel.serverId !== null) {
      next(new AppError(HTTP_NOT_FOUND, 'DM_NOT_FOUND', 'DM not found'));
      return;
    }

    if (parsed.data.name !== undefined && membership.channel.type === 'GROUP_DM') {
      await prisma.channel.update({ where: { id: channelId }, data: { name: parsed.data.name } });
    }
    if (parsed.data.muted !== undefined || parsed.data.hidden !== undefined) {
      await prisma.channelMember.update({
        where: { channelId_userId: { channelId, userId } },
        data: {
          ...(parsed.data.muted !== undefined ? { muted: parsed.data.muted } : {}),
          ...(parsed.data.hidden !== undefined ? { hidden: parsed.data.hidden } : {}),
        },
      });
    }

    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

dmsRouter.post('/:channelId/members', async (req, res, next) => {
  try {
    const parsed = AddDmMemberRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Valid userId is required'));
      return;
    }

    const channelId = req.params.channelId!;
    const actorId = req.authUser!.id;
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: { channelMembers: true },
    });
    if (!channel || channel.type !== 'GROUP_DM') {
      next(new AppError(HTTP_NOT_FOUND, 'GROUP_DM_NOT_FOUND', 'Group DM not found'));
      return;
    }
    if (!channel.channelMembers.some((m) => m.userId === actorId)) {
      next(new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'You are not in this group DM'));
      return;
    }
    if (channel.channelMembers.length >= GROUP_DM_MAX_MEMBERS) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'GROUP_DM_FULL',
          `Group DMs support at most ${GROUP_DM_MAX_MEMBERS} members`,
        ),
      );
      return;
    }

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { whoCanDm: true },
    });
    const check = await checkCanDmUser(actorId, parsed.data.userId, target?.whoCanDm ?? 'everyone');
    if (!check.allowed) {
      next(new AppError(HTTP_FORBIDDEN, check.code ?? 'FORBIDDEN', check.message ?? 'Cannot add user'));
      return;
    }

    await prisma.channelMember.upsert({
      where: { channelId_userId: { channelId, userId: parsed.data.userId } },
      create: { channelId, userId: parsed.data.userId },
      update: { hidden: false },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

dmsRouter.delete('/:channelId/members/:userId', async (req, res, next) => {
  try {
    const channelId = req.params.channelId!;
    const targetUserId = req.params.userId!;
    const actorId = req.authUser!.id;
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel || channel.type !== 'GROUP_DM') {
      next(new AppError(HTTP_NOT_FOUND, 'GROUP_DM_NOT_FOUND', 'Group DM not found'));
      return;
    }
    if (targetUserId !== actorId && channel.ownerId !== actorId) {
      next(new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'Only the group owner can remove other members'));
      return;
    }

    await prisma.channelMember.deleteMany({ where: { channelId, userId: targetUserId } });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

dmsRouter.post('/:channelId/owner', async (req, res, next) => {
  try {
    const parsed = TransferDmOwnerRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'newOwnerId is required'));
      return;
    }

    const channelId = req.params.channelId!;
    const actorId = req.authUser!.id;
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: { channelMembers: true },
    });
    if (!channel || channel.type !== 'GROUP_DM') {
      next(new AppError(HTTP_NOT_FOUND, 'GROUP_DM_NOT_FOUND', 'Group DM not found'));
      return;
    }
    if (channel.ownerId !== actorId) {
      next(new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'Only the current owner can transfer ownership'));
      return;
    }
    if (!channel.channelMembers.some((m) => m.userId === parsed.data.newOwnerId)) {
      next(new AppError(HTTP_BAD_REQUEST, 'NOT_A_MEMBER', 'New owner must be in the group DM'));
      return;
    }

    await prisma.channel.update({
      where: { id: channelId },
      data: { ownerId: parsed.data.newOwnerId },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
