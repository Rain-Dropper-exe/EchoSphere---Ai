// P3 privacy enforcement helpers used by friend requests, DMs, and group DM adds.
// Checks bidirectional blocks first, then `whoCanFriend` and `whoCanDm` rules.

import { prisma } from '../../lib/prisma.js';
import { areUsersBlocked } from './dms.routes.js';

export async function areUsersFriends(userA: string, userB: string): Promise<boolean> {
  const row = await prisma.friendship.findFirst({
    where: {
      status: 'ACCEPTED',
      OR: [
        { requesterId: userA, addresseeId: userB },
        { requesterId: userB, addresseeId: userA },
      ],
    },
    select: { id: true },
  });
  return row !== null;
}

export async function doUsersShareSpace(userA: string, userB: string): Promise<boolean> {
  const [aServers, bServers] = await Promise.all([
    prisma.serverMember.findMany({ where: { userId: userA }, select: { serverId: true } }),
    prisma.serverMember.findMany({ where: { userId: userB }, select: { serverId: true } }),
  ]);
  const bSet = new Set(bServers.map((s) => s.serverId));
  return aServers.some((s) => bSet.has(s.serverId));
}

export async function areFriendsOfFriends(userA: string, userB: string): Promise<boolean> {
  const [aFriends, bFriends] = await Promise.all([
    prisma.friendship.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userA }, { addresseeId: userA }],
      },
      select: { requesterId: true, addresseeId: true },
    }),
    prisma.friendship.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userB }, { addresseeId: userB }],
      },
      select: { requesterId: true, addresseeId: true },
    }),
  ]);
  const aSet = new Set(aFriends.map((f) => (f.requesterId === userA ? f.addresseeId : f.requesterId)));
  return bFriends.some((f) => {
    const other = f.requesterId === userB ? f.addresseeId : f.requesterId;
    return aSet.has(other);
  });
}

export function evaluateFriendPrivacy(
  rule: string,
  opts: { isBlocked: boolean; isFriendOfFriend: boolean },
): { allowed: boolean; code?: string; message?: string } {
  if (opts.isBlocked) {
    return { allowed: false, code: 'USER_BLOCKED', message: 'Cannot send friend request to this user' };
  }
  if (rule === 'nobody') {
    return { allowed: false, code: 'PRIVACY_RESTRICTED', message: 'This user is not accepting friend requests' };
  }
  if (rule === 'friends_of_friends' && !opts.isFriendOfFriend) {
    return {
      allowed: false,
      code: 'PRIVACY_RESTRICTED',
      message: 'This user only accepts friend requests from friends of friends',
    };
  }
  return { allowed: true };
}

export function evaluateDmPrivacy(
  rule: string,
  opts: { isBlocked: boolean; isFriend: boolean; sharesSpace: boolean },
): { allowed: boolean; code?: string; message?: string } {
  if (opts.isBlocked) {
    return { allowed: false, code: 'USER_BLOCKED', message: 'Cannot message a blocked user' };
  }
  if (rule === 'nobody') {
    return {
      allowed: false,
      code: 'PRIVACY_RESTRICTED',
      message: 'This user is not accepting direct messages',
    };
  }
  if (rule === 'friends_only' && !opts.isFriend) {
    return {
      allowed: false,
      code: 'PRIVACY_RESTRICTED',
      message: 'This user only accepts direct messages from friends',
    };
  }
  if (rule === 'shared_space' && !opts.isFriend && !opts.sharesSpace) {
    return {
      allowed: false,
      code: 'PRIVACY_RESTRICTED',
      message: 'You must share a Space or be friends to message this user',
    };
  }
  return { allowed: true };
}

export async function checkCanSendFriendRequest(
  senderId: string,
  targetId: string,
  targetRule: string,
): Promise<{ allowed: boolean; code?: string; message?: string }> {
  const isBlocked = await areUsersBlocked(senderId, targetId);
  const isFriendOfFriend =
    !isBlocked && targetRule === 'friends_of_friends'
      ? await areFriendsOfFriends(senderId, targetId)
      : false;
  return evaluateFriendPrivacy(targetRule, { isBlocked, isFriendOfFriend });
}

export async function checkCanDmUser(
  senderId: string,
  targetId: string,
  targetRule: string,
): Promise<{ allowed: boolean; code?: string; message?: string }> {
  const isBlocked = await areUsersBlocked(senderId, targetId);
  const isFriend = !isBlocked ? await areUsersFriends(senderId, targetId) : false;
  const sharesSpace =
    !isBlocked && !isFriend && targetRule === 'shared_space'
      ? await doUsersShareSpace(senderId, targetId)
      : false;
  return evaluateDmPrivacy(targetRule, { isBlocked, isFriend, sharesSpace });
}
