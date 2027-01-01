// Express router for friends and blocking (/api/v1/friends).
// Supports send request, accept, decline, remove friend / unblock, and block user.

import {
  BlockUserRequestSchema,
  SendFriendRequestSchema,
  type FriendshipItem,
  type FriendshipStatus,
  type ListFriendsResponse,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { checkCanSendFriendRequest } from './privacy.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

friendsRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const rows = await prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      include: {
        requester: { select: { id: true, username: true, isBot: true } },
        addressee: { select: { id: true, username: true, isBot: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const friends: FriendshipItem[] = [];
    const pending: FriendshipItem[] = [];
    const blocked: FriendshipItem[] = [];

    for (const row of rows as Array<{
      id: string;
      requesterId: string;
      addresseeId: string;
      status: FriendshipStatus;
      createdAt: Date;
      requester: { id: string; username: string; isBot: boolean };
      addressee: { id: string; username: string; isBot: boolean };
    }>) {
      const isOutgoing = row.requesterId === userId;
      const other = isOutgoing ? row.addressee : row.requester;
      const item: FriendshipItem = {
        id: row.id,
        status: row.status,
        direction: isOutgoing ? 'outgoing' : 'incoming',
        user: other,
        createdAt: row.createdAt.toISOString(),
      };

      if (row.status === 'ACCEPTED') friends.push(item);
      else if (row.status === 'PENDING') pending.push(item);
      else if (row.status === 'BLOCKED' && isOutgoing) blocked.push(item);
    }

    const body: ListFriendsResponse = { friends, pending, blocked };
    res.json(body);
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/requests', async (req, res, next) => {
  try {
    const parsed = SendFriendRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          HTTP_BAD_REQUEST,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid username',
        ),
      );
      return;
    }

    const userId = req.authUser!.id;
    const target = await prisma.user.findUnique({
      where: { username: parsed.data.username },
      select: { id: true, username: true, isBot: true, whoCanFriend: true },
    });
    if (!target) {
      next(new AppError(HTTP_NOT_FOUND, 'USER_NOT_FOUND', 'User not found'));
      return;
    }
    if (target.id === userId) {
      next(new AppError(HTTP_BAD_REQUEST, 'INVALID_TARGET', 'You cannot add yourself'));
      return;
    }
    const privacyCheck = await checkCanSendFriendRequest(userId, target.id, target.whoCanFriend);
    if (!privacyCheck.allowed) {
      next(
        new AppError(
          HTTP_FORBIDDEN,
          privacyCheck.code ?? 'FORBIDDEN',
          privacyCheck.message ?? 'Cannot send friend request to this user',
        ),
      );
      return;
    }

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: userId, addresseeId: target.id },
          { requesterId: target.id, addresseeId: userId },
        ],
      },
    });
    if (existing) {
      next(new AppError(HTTP_BAD_REQUEST, 'FRIENDSHIP_EXISTS', 'Request or friendship already exists'));
      return;
    }

    const created = await prisma.friendship.create({
      data: {
        id: createId(),
        requesterId: userId,
        addresseeId: target.id,
        status: 'PENDING',
      },
    });

    const item: FriendshipItem = {
      id: created.id,
      status: 'PENDING',
      direction: 'outgoing',
      user: target,
      createdAt: created.createdAt.toISOString(),
    };
    res.status(HTTP_CREATED).json({ friendship: item });
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/requests/:friendshipId/accept', async (req, res, next) => {
  try {
    const updated = await prisma.friendship.updateMany({
      where: {
        id: req.params.friendshipId!,
        addresseeId: req.authUser!.id,
        status: 'PENDING',
      },
      data: { status: 'ACCEPTED' },
    });
    if (updated.count === 0) {
      next(new AppError(HTTP_NOT_FOUND, 'REQUEST_NOT_FOUND', 'Pending friend request not found'));
      return;
    }
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/requests/:friendshipId/decline', async (req, res, next) => {
  try {
    const deleted = await prisma.friendship.deleteMany({
      where: {
        id: req.params.friendshipId!,
        OR: [{ addresseeId: req.authUser!.id }, { requesterId: req.authUser!.id }],
        status: 'PENDING',
      },
    });
    if (deleted.count === 0) {
      next(new AppError(HTTP_NOT_FOUND, 'REQUEST_NOT_FOUND', 'Pending friend request not found'));
      return;
    }
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/block', async (req, res, next) => {
  try {
    const parsed = BlockUserRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Valid userId is required'));
      return;
    }
    const userId = req.authUser!.id;
    const targetId = parsed.data.userId;
    if (userId === targetId) {
      next(new AppError(HTTP_BAD_REQUEST, 'INVALID_TARGET', 'You cannot block yourself'));
      return;
    }

    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: userId, addresseeId: targetId },
          { requesterId: targetId, addresseeId: userId },
        ],
      },
    });

    await prisma.friendship.create({
      data: {
        id: createId(),
        requesterId: userId,
        addresseeId: targetId,
        status: 'BLOCKED',
      },
    });

    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

friendsRouter.delete('/:targetUserId', async (req, res, next) => {
  try {
    const userId = req.authUser!.id;
    const targetUserId = req.params.targetUserId!;
    await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: userId, addresseeId: targetUserId },
          { requesterId: targetUserId, addresseeId: userId, status: { not: 'BLOCKED' } },
        ],
      },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});
