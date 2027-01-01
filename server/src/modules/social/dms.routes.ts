// Express router for direct messages and group DMs (/api/v1/dms).
// DMs reuse the existing Channel and Message models (with serverId = null and ChannelMember rows).
// Blocked users cannot create or send messages inside a 1:1 DM.

import {
  CreateDmRequestSchema,
  type DmChannelResponse,
  type DmChannelType,
  type ListDmsResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_CREATED = 201;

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
      where: { userId },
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
      dms: memberships.map((m: {
        channel: {
          id: string;
          type: string;
          name: string;
          createdAt: Date;
          channelMembers: Array<{
            userId: string;
            user: { username: string; isBot: boolean };
          }>;
        };
      }) => ({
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

    // Enforce block rules before creating a DM channel.
    for (const recipientId of uniqueRecipients) {
      if (await areUsersBlocked(userId, recipientId)) {
        next(
          new AppError(
            HTTP_FORBIDDEN,
            'USER_BLOCKED',
            'Cannot message a user who is blocked or has blocked you',
          ),
        );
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
        participants: created.channelMembers.map((cm: {
          userId: string;
          user: { username: string; isBot: boolean };
        }) => ({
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
