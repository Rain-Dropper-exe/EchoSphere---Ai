// Express RBAC middleware for server-scoped routes.
// Always checks server membership FIRST, attaches `req.serverMembership`,
// and evaluates effective permissions via `computePermissions` from @echosphere/shared.

import {
  computePermissions,
  DEFAULT_EVERYONE_PERMISSIONS,
  hasPerm,
  PERMISSIONS,
  type PermissionOverwriteInput,
  type ServerRole,
} from '@echosphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from './errorHandler.js';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

// Legacy ADMIN enum baseline bits (explicitly excludes Administrator and ManageSpace
// so room overwrites still apply and owner-only Space deletion stays protected).
const LEGACY_ADMIN_PERMISSIONS: bigint =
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

export interface ServerMembershipContext {
  serverId: string;
  userId: string;
  role: ServerRole;
  isOwner: boolean;
}

export interface MemberPermissionContext {
  membership: ServerMembershipContext;
  permissions: bigint;
  highestRolePosition: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      serverMembership?: ServerMembershipContext;
    }
  }
}

function parsePermissionBits(raw: string | undefined | null): bigint {
  if (!raw) return 0n;
  try {
    return BigInt(raw);
  } catch {
    return 0n;
  }
}

export async function getMembershipOrThrow(
  serverId: string,
  userId: string,
): Promise<ServerMembershipContext> {
  const member = await prisma.serverMember.findUnique({
    where: {
      serverId_userId: { serverId, userId },
    },
    select: {
      serverId: true,
      userId: true,
      role: true,
    },
  });

  if (!member) {
    throw new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'You are not a member of this server');
  }

  const server = await prisma.server.findUnique({
    where: { id: serverId },
    select: { ownerId: true },
  });

  const isOwner = server?.ownerId === userId || member.role === 'OWNER';

  return {
    serverId: member.serverId,
    userId: member.userId,
    role: member.role as ServerRole,
    isOwner,
  };
}

/**
 * Loads the member's server ownership, @everyone role, assigned custom roles,
 * and optional room overwrites, then evaluates effective permissions through
 * the single pure `computePermissions` function in @echosphere/shared.
 */
export async function computeMemberPermissions(
  serverId: string,
  userId: string,
  channelId?: string,
): Promise<MemberPermissionContext> {
  const membership = await getMembershipOrThrow(serverId, userId);

  const everyoneRole = await prisma.role.findFirst({
    where: { serverId, isEveryone: true },
    select: { id: true, permissions: true, position: true },
  });

  const assignedRoles = await prisma.memberRole.findMany({
    where: { serverId, userId },
    include: {
      role: {
        select: { id: true, permissions: true, position: true, isEveryone: true },
      },
    },
  });

  const memberRoleIds = new Set(assignedRoles.map((mr) => mr.role.id));
  const rolePermissions: bigint[] = assignedRoles.map((mr) => parsePermissionBits(mr.role.permissions));

  if (membership.role === 'ADMIN') {
    rolePermissions.push(LEGACY_ADMIN_PERMISSIONS);
  }

  let highestRolePosition = assignedRoles.reduce(
    (max, mr) => Math.max(max, mr.role.position),
    everyoneRole?.position ?? 0,
  );
  if (membership.role === 'ADMIN') {
    highestRolePosition = Math.max(highestRolePosition, 100);
  }
  if (membership.isOwner) {
    highestRolePosition = Number.MAX_SAFE_INTEGER;
  }

  let overwrites: PermissionOverwriteInput[] | undefined;
  if (channelId) {
    const dbOverwrites = await prisma.roomOverwrite.findMany({
      where: { channelId },
      select: { targetType: true, targetId: true, allow: true, deny: true },
    });

    overwrites = [];
    for (const ow of dbOverwrites) {
      const allow = parsePermissionBits(ow.allow);
      const deny = parsePermissionBits(ow.deny);
      if (ow.targetType === 'role' && everyoneRole && ow.targetId === everyoneRole.id) {
        overwrites.push({ targetType: 'everyone', allow, deny });
      } else if (ow.targetType === 'role' && memberRoleIds.has(ow.targetId)) {
        overwrites.push({ targetType: 'role', allow, deny });
      } else if (ow.targetType === 'member' && ow.targetId === userId) {
        overwrites.push({ targetType: 'member', allow, deny });
      }
    }
  }

  const permissions = computePermissions({
    isOwner: membership.isOwner,
    everyonePermissions: everyoneRole
      ? parsePermissionBits(everyoneRole.permissions)
      : DEFAULT_EVERYONE_PERMISSIONS,
    rolePermissions,
    overwrites,
  });

  return {
    membership,
    permissions,
    highestRolePosition,
  };
}

export async function hasMemberPermission(
  serverId: string,
  userId: string,
  flag: bigint,
  channelId?: string,
): Promise<boolean> {
  const ctx = await computeMemberPermissions(serverId, userId, channelId);
  return hasPerm(ctx.permissions, flag);
}

export function requireServerMember(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const userId = req.authUser?.id;
  const serverId = req.params.serverId;

  if (!userId) {
    next(new AppError(HTTP_UNAUTHORIZED, 'UNAUTHORIZED', 'Authentication required'));
    return Promise.resolve();
  }
  if (!serverId) {
    next(new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'Server ID is required'));
    return Promise.resolve();
  }

  return getMembershipOrThrow(serverId, userId)
    .then((membership) => {
      req.serverMembership = membership;
      next();
    })
    .catch((err) => next(err));
}

export function requireServerOwner(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const membership = req.serverMembership;
  if (!membership) {
    next(new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'Server membership check required'));
    return;
  }
  if (!membership.isOwner) {
    next(
      new AppError(
        HTTP_FORBIDDEN,
        'FORBIDDEN',
        'Only the Space owner can perform this action',
      ),
    );
    return;
  }
  next();
}

export function requirePermission(flag: bigint, label?: string) {
  return (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const membership = req.serverMembership;
    if (!membership) {
      next(new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'Server membership check required'));
      return Promise.resolve();
    }
    const channelId = typeof req.params.channelId === 'string' ? req.params.channelId : undefined;
    return computeMemberPermissions(membership.serverId, membership.userId, channelId)
      .then((ctx) => {
        if (!hasPerm(ctx.permissions, flag)) {
          next(
            new AppError(
              HTTP_FORBIDDEN,
              'FORBIDDEN',
              label
                ? `You do not have permission to perform: ${label}`
                : 'You do not have permission to perform this action',
            ),
          );
          return;
        }
        next();
      })
      .catch((err) => next(err));
  };
}
