// Service layer for server invite links (create, list, revoke, and join by code).
// Invite codes use cryptographic random bytes encoded in URL-safe base64url.

import crypto from 'node:crypto';
import type {
  CreateInviteRequest,
  InvitePublic,
  ServerRole,
  ServerSummary,
} from '@echosphere/shared';
import { emitDomainEventSafely } from '../../events/eventBus.js';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

const INVITE_CODE_BYTES = 6; // 8 base64url characters (~48 bits of entropy)
const MS_PER_HOUR = 60 * 60 * 1000;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

function toInvitePublic(inv: {
  id: string;
  code: string;
  serverId: string;
  createdById: string;
  expiresAt: Date | null;
  maxUses: number | null;
  uses: number;
  createdAt: Date;
}): InvitePublic {
  return {
    id: inv.id,
    code: inv.code,
    serverId: inv.serverId,
    createdById: inv.createdById,
    expiresAt: inv.expiresAt ? inv.expiresAt.toISOString() : null,
    maxUses: inv.maxUses,
    uses: inv.uses,
    createdAt: inv.createdAt.toISOString(),
  };
}

export async function createInvite(
  serverId: string,
  createdById: string,
  input: CreateInviteRequest,
): Promise<InvitePublic> {
  const code = crypto.randomBytes(INVITE_CODE_BYTES).toString('base64url');
  const expiresAt = input.expiresInHours
    ? new Date(Date.now() + input.expiresInHours * MS_PER_HOUR)
    : null;

  const created = await prisma.invite.create({
    data: {
      id: createId(),
      code,
      serverId,
      createdById,
      expiresAt,
      maxUses: input.maxUses ?? null,
    },
  });

  return toInvitePublic(created);
}

export async function listInvites(serverId: string): Promise<InvitePublic[]> {
  const invites = await prisma.invite.findMany({
    where: { serverId },
    orderBy: { createdAt: 'desc' },
  });
  return invites.map(toInvitePublic);
}

export async function revokeInvite(serverId: string, inviteId: string): Promise<void> {
  const deleted = await prisma.invite.deleteMany({
    where: { id: inviteId, serverId },
  });
  if (deleted.count === 0) {
    throw new AppError(HTTP_NOT_FOUND, 'INVITE_NOT_FOUND', 'Invite not found');
  }
}

export async function joinByInviteCode(code: string, userId: string): Promise<ServerSummary> {
  const invite = await prisma.invite.findUnique({
    where: { code },
    include: {
      server: {
        select: { id: true, name: true, iconUrl: true, ownerId: true, createdAt: true },
      },
    },
  });

  if (!invite) {
    throw new AppError(HTTP_NOT_FOUND, 'INVITE_NOT_FOUND', 'Invite code is invalid');
  }
  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
    throw new AppError(HTTP_BAD_REQUEST, 'INVITE_EXPIRED', 'This invite has expired');
  }
  if (invite.maxUses !== null && invite.uses >= invite.maxUses) {
    throw new AppError(HTTP_BAD_REQUEST, 'INVITE_EXHAUSTED', 'This invite has reached max uses');
  }

  const existingMember = await prisma.serverMember.findUnique({
    where: { serverId_userId: { serverId: invite.serverId, userId } },
    select: { role: true },
  });

  if (existingMember) {
    return {
      id: invite.server.id,
      name: invite.server.name,
      iconUrl: invite.server.iconUrl,
      ownerId: invite.server.ownerId,
      role: existingMember.role as ServerRole,
      createdAt: invite.server.createdAt.toISOString(),
    };
  }

  await prisma.$transaction([
    prisma.serverMember.create({
      data: {
        serverId: invite.serverId,
        userId,
        role: 'MEMBER',
      },
    }),
    prisma.invite.update({
      where: { id: invite.id },
      data: { uses: { increment: 1 } },
    }),
  ]);

  const joiningUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true, isBot: true },
  });
  if (joiningUser) {
    emitDomainEventSafely({
      type: 'member.joined',
      occurredAt: new Date().toISOString(),
      payload: {
        serverId: invite.serverId,
        member: {
          userId,
          username: joiningUser.username,
          isBot: joiningUser.isBot,
          role: 'MEMBER',
          joinedAt: new Date().toISOString(),
        },
      },
    });
  }

  return {
    id: invite.server.id,
    name: invite.server.name,
    iconUrl: invite.server.iconUrl,
    ownerId: invite.server.ownerId,
    role: 'MEMBER',
    createdAt: invite.server.createdAt.toISOString(),
  };
}
