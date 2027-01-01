// Express RBAC middleware for server-scoped routes.
// Always checks server membership FIRST, attaches `req.serverMembership`,
// and lets subsequent guards check role or declarative permission from @echosphere/shared.

import { hasPermission, type Permission, type ServerRole } from '@echosphere/shared';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from './errorHandler.js';

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

export interface ServerMembershipContext {
  serverId: string;
  userId: string;
  role: ServerRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      serverMembership?: ServerMembershipContext;
    }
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

  return {
    serverId: member.serverId,
    userId: member.userId,
    role: member.role as ServerRole,
  };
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

export function requireServerRole(...allowedRoles: ServerRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const membership = req.serverMembership;
    if (!membership) {
      next(new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'Server membership check required'));
      return;
    }
    if (!allowedRoles.includes(membership.role)) {
      next(
        new AppError(
          HTTP_FORBIDDEN,
          'INSUFFICIENT_ROLE',
          `This action requires one of these roles: ${allowedRoles.join(', ')}`,
        ),
      );
      return;
    }
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const membership = req.serverMembership;
    if (!membership) {
      next(new AppError(HTTP_FORBIDDEN, 'NOT_A_MEMBER', 'Server membership check required'));
      return;
    }
    if (!hasPermission(membership.role, permission)) {
      next(
        new AppError(
          HTTP_FORBIDDEN,
          'FORBIDDEN',
          `You do not have permission to perform: ${permission}`,
        ),
      );
      return;
    }
    next();
  };
}
