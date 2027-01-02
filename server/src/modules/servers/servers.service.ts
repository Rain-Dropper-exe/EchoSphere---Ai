// Service layer for servers and server membership management.
// Handles creating a server with a default #general channel in a transaction,
// listing a user's servers, leaving, kicking (ADMIN+), and role changes (OWNER).

import {
  canManageRole,
  DEFAULT_EVERYONE_PERMISSIONS,
  PERMISSIONS,
  type ChangeMemberRoleRequest,
  type CreateServerRequest,
  type ServerDetail,
  type ServerMemberPublic,
  type ServerRole,
  type ServerSummary,
} from '@echosphere/shared';
import { emitDomainEventSafely } from '../../events/eventBus.js';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { computeMemberPermissions } from '../../middleware/requireServer.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

export async function createServer(
  ownerId: string,
  input: CreateServerRequest,
): Promise<ServerDetail> {
  const serverId = createId();
  const channelId = createId();

  // Wrap server, owner membership, and default #general channel in a transaction
  // so a server is never left half-created without an owner or channel.
  const server = await prisma.$transaction(async (tx) => {
    const created = await tx.server.create({
      data: {
        id: serverId,
        name: input.name,
        ownerId,
      },
    });

    await tx.serverMember.create({
      data: {
        serverId,
        userId: ownerId,
        role: 'OWNER',
      },
    });

    await tx.role.create({
      data: {
        id: createId(),
        serverId,
        name: '@everyone',
        position: 0,
        permissions: String(DEFAULT_EVERYONE_PERMISSIONS),
        isEveryone: true,
      },
    });

    const defaultChannel = await tx.channel.create({
      data: {
        id: channelId,
        serverId,
        name: 'general',
        type: 'TEXT',
        position: 0,
      },
    });

    return { created, defaultChannel };
  });

  return {
    id: server.created.id,
    name: server.created.name,
    iconUrl: server.created.iconUrl,
    ownerId: server.created.ownerId,
    role: 'OWNER',
    createdAt: server.created.createdAt.toISOString(),
    channels: [
      {
        id: server.defaultChannel.id,
        serverId: server.defaultChannel.serverId ?? server.created.id,
        name: server.defaultChannel.name,
        type: server.defaultChannel.type as 'TEXT' | 'VOICE',
        position: server.defaultChannel.position,
        createdAt: server.defaultChannel.createdAt.toISOString(),
      },
    ],
    memberCount: 1,
  };
}

export async function listUserServers(userId: string): Promise<ServerSummary[]> {
  const memberships = await prisma.serverMember.findMany({
    where: { userId },
    include: {
      server: {
        select: { id: true, name: true, iconUrl: true, ownerId: true, createdAt: true },
      },
    },
    orderBy: { joinedAt: 'asc' },
  });

  return memberships.map((m: {
    role: string;
    server: { id: string; name: string; iconUrl: string | null; ownerId: string; createdAt: Date };
  }) => ({
    id: m.server.id,
    name: m.server.name,
    iconUrl: m.server.iconUrl,
    ownerId: m.server.ownerId,
    role: m.role as ServerRole,
    createdAt: m.server.createdAt.toISOString(),
  }));
}

export async function getServerDetail(
  serverId: string,
  role: ServerRole,
): Promise<ServerDetail> {
  const server = await prisma.server.findUnique({
    where: { id: serverId },
    include: {
      channels: { orderBy: { position: 'asc' } },
      _count: { select: { members: true } },
    },
  });

  if (!server) {
    throw new AppError(HTTP_NOT_FOUND, 'SERVER_NOT_FOUND', 'Server not found');
  }

  return {
    id: server.id,
    name: server.name,
    iconUrl: server.iconUrl,
    ownerId: server.ownerId,
    role,
    createdAt: server.createdAt.toISOString(),
    channels: server.channels.map((ch) => ({
      id: ch.id,
      serverId: ch.serverId ?? server.id,
      name: ch.name,
      type: ch.type as 'TEXT' | 'VOICE',
      position: ch.position,
      createdAt: ch.createdAt.toISOString(),
    })),
    memberCount: server._count.members,
  };
}

export async function deleteServer(serverId: string): Promise<void> {
  await prisma.server.delete({ where: { id: serverId } });
}

export async function listServerMembers(serverId: string): Promise<ServerMemberPublic[]> {
  const members = await prisma.serverMember.findMany({
    where: { serverId },
    include: {
      user: { select: { id: true, username: true, isBot: true } },
    },
    orderBy: { joinedAt: 'asc' },
  });

  return members.map((m: {
    userId: string;
    role: string;
    joinedAt: Date;
    user: { username: string; isBot: boolean };
  }) => ({
    userId: m.userId,
    username: m.user.username,
    isBot: m.user.isBot,
    role: m.role as ServerRole,
    joinedAt: m.joinedAt.toISOString(),
  }));
}

export async function leaveServer(serverId: string, userId: string, isOwner: boolean): Promise<void> {
  if (isOwner) {
    throw new AppError(
      HTTP_BAD_REQUEST,
      'OWNER_CANNOT_LEAVE',
      'Server owner cannot leave. Delete the server instead.',
    );
  }
  await prisma.serverMember.delete({
    where: { serverId_userId: { serverId, userId } },
  });
  emitDomainEventSafely({
    type: 'member.left',
    occurredAt: new Date().toISOString(),
    payload: { serverId, userId },
  });
}

export async function kickMember(
  serverId: string,
  actorId: string,
  targetUserId: string,
): Promise<void> {
  if (actorId === targetUserId) {
    throw new AppError(HTTP_BAD_REQUEST, 'CANNOT_KICK_SELF', 'Use leave instead of kicking yourself');
  }

  const target = await prisma.serverMember.findUnique({
    where: { serverId_userId: { serverId, userId: targetUserId } },
    select: { role: true },
  });

  if (!target) {
    throw new AppError(HTTP_NOT_FOUND, 'MEMBER_NOT_FOUND', 'Member not found in this server');
  }

  const [actorCtx, targetCtx] = await Promise.all([
    computeMemberPermissions(serverId, actorId),
    computeMemberPermissions(serverId, targetUserId),
  ]);

  if (targetCtx.membership.isOwner) {
    throw new AppError(HTTP_FORBIDDEN, 'CANNOT_KICK_OWNER', 'Cannot kick the server owner');
  }

  if (!canManageRole(actorCtx.highestRolePosition, targetCtx.highestRolePosition, actorCtx.membership.isOwner)) {
    throw new AppError(HTTP_FORBIDDEN, 'INSUFFICIENT_ROLE', 'You cannot kick a member with equal or higher role');
  }

  await prisma.serverMember.delete({
    where: { serverId_userId: { serverId, userId: targetUserId } },
  });
  emitDomainEventSafely({
    type: 'member.left',
    occurredAt: new Date().toISOString(),
    payload: { serverId, userId: targetUserId },
  });
}

const ADMIN_ROLE_PERMISSIONS: bigint =
  PERMISSIONS.ManageRooms |
  PERMISSIONS.ManageRoles |
  PERMISSIONS.ManageMessages |
  PERMISSIONS.CreateInvite |
  PERMISSIONS.ManageNicknames |
  PERMISSIONS.KickMembers |
  PERMISSIONS.BanMembers |
  PERMISSIONS.TimeoutMembers |
  PERMISSIONS.ManageEmoji |
  PERMISSIONS.ManageWebhooks |
  PERMISSIONS.ViewAuditLog;

export async function changeMemberRole(
  serverId: string,
  targetUserId: string,
  input: ChangeMemberRoleRequest,
): Promise<ServerMemberPublic> {
  const target = await prisma.serverMember.findUnique({
    where: { serverId_userId: { serverId, userId: targetUserId } },
    include: { user: { select: { username: true, isBot: true } } },
  });

  if (!target) {
    throw new AppError(HTTP_NOT_FOUND, 'MEMBER_NOT_FOUND', 'Member not found in this server');
  }
  const server = await prisma.server.findUnique({
    where: { id: serverId },
    select: { ownerId: true },
  });
  if (server?.ownerId === targetUserId) {
    throw new AppError(HTTP_BAD_REQUEST, 'CANNOT_CHANGE_OWNER_ROLE', 'Cannot change the owner role');
  }

  // Keep Role/MemberRole rows as the single source of truth for computePermissions.
  let adminRole = await prisma.role.findFirst({
    where: { serverId, name: 'Admin', isEveryone: false },
    select: { id: true },
  });
  if (input.role === 'ADMIN') {
    if (!adminRole) {
      adminRole = await prisma.role.create({
        data: {
          id: createId(),
          serverId,
          name: 'Admin',
          position: 100,
          permissions: String(ADMIN_ROLE_PERMISSIONS),
          hoist: true,
          isEveryone: false,
        },
        select: { id: true },
      });
    }
    await prisma.memberRole.upsert({
      where: {
        serverId_userId_roleId: { serverId, userId: targetUserId, roleId: adminRole.id },
      },
      create: { serverId, userId: targetUserId, roleId: adminRole.id },
      update: {},
    });
  } else if (adminRole) {
    await prisma.memberRole.deleteMany({
      where: { serverId, userId: targetUserId, roleId: adminRole.id },
    });
  }

  const updated = await prisma.serverMember.update({
    where: { serverId_userId: { serverId, userId: targetUserId } },
    data: { role: input.role },
    include: { user: { select: { username: true, isBot: true } } },
  });

  return {
    userId: updated.userId,
    username: updated.user.username,
    isBot: updated.user.isBot,
    role: updated.role as ServerRole,
    joinedAt: updated.joinedAt.toISOString(),
  };
}
