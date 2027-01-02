// Express routers for P4 Space governance: roles, sections, bans, audit log,
// custom emoji, timeouts, nicknames, and room permission overwrites.

import {
  canManageRole,
  CreateBanRequestSchema,
  CreateCustomEmojiRequestSchema,
  CreateRoleRequestSchema,
  CreateSectionRequestSchema,
  DEFAULT_EVERYONE_PERMISSIONS,
  PERMISSIONS,
  TimeoutMemberRequestSchema,
  UpdateNicknameRequestSchema,
  UpdateRoleRequestSchema,
  UpsertRoomOverwriteRequestSchema,
} from '@echosphere/shared';
import { Router } from 'express';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import {
  computeMemberPermissions,
  hasMemberPermission,
  requirePermission,
  requireServerMember,
} from '../../middleware/requireServer.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const HTTP_NO_CONTENT = 204;

async function writeAuditLog(
  serverId: string,
  actorId: string,
  action: string,
  targetType?: string,
  targetId?: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await prisma.auditLogEntry.create({
    data: {
      id: createId(),
      serverId,
      actorId,
      action,
      targetType: targetType ?? null,
      targetId: targetId ?? null,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
}

export const serverRolesRouter = Router({ mergeParams: true });
serverRolesRouter.use(requireAuth, requireServerMember);

serverRolesRouter.get('/', async (req, res, next) => {
  try {
    const serverId = (req.params as { serverId: string }).serverId;
    const rows = await prisma.role.findMany({
      where: { serverId },
      orderBy: { position: 'desc' },
    });
    res.json({
      roles: rows.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

serverRolesRouter.post('/', requirePermission(PERMISSIONS.ManageRoles, 'ManageRoles'), async (req, res, next) => {
  try {
    const parsed = CreateRoleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid role payload'));
      return;
    }
    const serverId = (req.params as { serverId: string }).serverId;
    const top = await prisma.role.findFirst({
      where: { serverId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    const role = await prisma.role.create({
      data: {
        id: createId(),
        serverId,
        name: parsed.data.name,
        color: parsed.data.color ?? null,
        permissions: parsed.data.permissions ?? String(DEFAULT_EVERYONE_PERMISSIONS),
        hoist: parsed.data.hoist,
        position: (top?.position ?? 0) + 1,
        isEveryone: false,
      },
    });
    await writeAuditLog(serverId, req.authUser!.id, 'role.created', 'role', role.id, {
      name: role.name,
    });
    res.status(HTTP_CREATED).json({ role: { ...role, createdAt: role.createdAt.toISOString() } });
  } catch (err) {
    next(err);
  }
});

serverRolesRouter.patch('/:roleId', requirePermission(PERMISSIONS.ManageRoles, 'ManageRoles'), async (req, res, next) => {
  try {
    const parsed = UpdateRoleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid role update'));
      return;
    }
    const { serverId, roleId } = req.params as { serverId: string; roleId: string };
    const existing = await prisma.role.findFirst({ where: { id: roleId, serverId } });
    if (!existing) {
      next(new AppError(HTTP_NOT_FOUND, 'ROLE_NOT_FOUND', 'Role not found'));
      return;
    }
    const actorCtx = await computeMemberPermissions(serverId, req.authUser!.id);
    if (!canManageRole(actorCtx.highestRolePosition, existing.position, actorCtx.membership.isOwner)) {
      next(new AppError(403, 'FORBIDDEN', 'You cannot modify a role equal to or higher than yours'));
      return;
    }
    const updated = await prisma.role.update({
      where: { id: roleId },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.color !== undefined ? { color: parsed.data.color } : {}),
        ...(parsed.data.permissions !== undefined ? { permissions: parsed.data.permissions } : {}),
        ...(parsed.data.hoist !== undefined ? { hoist: parsed.data.hoist } : {}),
        ...(parsed.data.position !== undefined ? { position: parsed.data.position } : {}),
      },
    });
    await writeAuditLog(serverId, req.authUser!.id, 'role.updated', 'role', roleId);
    res.json({ role: { ...updated, createdAt: updated.createdAt.toISOString() } });
  } catch (err) {
    next(err);
  }
});

serverRolesRouter.delete('/:roleId', requirePermission(PERMISSIONS.ManageRoles, 'ManageRoles'), async (req, res, next) => {
  try {
    const { serverId, roleId } = req.params as { serverId: string; roleId: string };
    const existing = await prisma.role.findFirst({ where: { id: roleId, serverId } });
    if (!existing || existing.isEveryone) {
      next(new AppError(HTTP_BAD_REQUEST, 'CANNOT_DELETE_ROLE', 'Role cannot be deleted'));
      return;
    }
    const actorCtx = await computeMemberPermissions(serverId, req.authUser!.id);
    if (!canManageRole(actorCtx.highestRolePosition, existing.position, actorCtx.membership.isOwner)) {
      next(new AppError(403, 'FORBIDDEN', 'You cannot delete a role equal to or higher than yours'));
      return;
    }
    await prisma.role.delete({ where: { id: roleId } });
    await writeAuditLog(serverId, req.authUser!.id, 'role.deleted', 'role', roleId);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

serverRolesRouter.post(
  '/:roleId/members/:userId',
  requirePermission(PERMISSIONS.ManageRoles, 'ManageRoles'),
  async (req, res, next) => {
    try {
      const { serverId, roleId, userId } = req.params as {
        serverId: string;
        roleId: string;
        userId: string;
      };
      const role = await prisma.role.findFirst({ where: { id: roleId, serverId } });
      if (!role || role.isEveryone) {
        next(new AppError(HTTP_NOT_FOUND, 'ROLE_NOT_FOUND', 'Assignable role not found'));
        return;
      }
      const actorCtx = await computeMemberPermissions(serverId, req.authUser!.id);
      if (!canManageRole(actorCtx.highestRolePosition, role.position, actorCtx.membership.isOwner)) {
        next(new AppError(403, 'FORBIDDEN', 'You cannot assign a role equal to or higher than yours'));
        return;
      }
      await prisma.memberRole.upsert({
        where: { serverId_userId_roleId: { serverId, userId, roleId } },
        create: { serverId, userId, roleId },
        update: {},
      });
      await writeAuditLog(serverId, req.authUser!.id, 'role.assigned', 'user', userId, { roleId });
      res.status(HTTP_NO_CONTENT).send();
    } catch (err) {
      next(err);
    }
  },
);

serverRolesRouter.delete(
  '/:roleId/members/:userId',
  requirePermission(PERMISSIONS.ManageRoles, 'ManageRoles'),
  async (req, res, next) => {
    try {
      const { serverId, roleId, userId } = req.params as {
        serverId: string;
        roleId: string;
        userId: string;
      };
      const role = await prisma.role.findFirst({ where: { id: roleId, serverId } });
      if (!role) {
        next(new AppError(HTTP_NOT_FOUND, 'ROLE_NOT_FOUND', 'Role not found'));
        return;
      }
      const actorCtx = await computeMemberPermissions(serverId, req.authUser!.id);
      if (!canManageRole(actorCtx.highestRolePosition, role.position, actorCtx.membership.isOwner)) {
        next(new AppError(403, 'FORBIDDEN', 'You cannot remove a role equal to or higher than yours'));
        return;
      }
      await prisma.memberRole.deleteMany({ where: { serverId, userId, roleId } });
      await writeAuditLog(serverId, req.authUser!.id, 'role.removed', 'user', userId, { roleId });
      res.status(HTTP_NO_CONTENT).send();
    } catch (err) {
      next(err);
    }
  },
);

export const serverSectionsRouter = Router({ mergeParams: true });
serverSectionsRouter.use(requireAuth, requireServerMember);

serverSectionsRouter.get('/', async (req, res, next) => {
  try {
    const serverId = (req.params as { serverId: string }).serverId;
    const sections = await prisma.section.findMany({
      where: { serverId },
      orderBy: { position: 'asc' },
    });
    res.json({ sections });
  } catch (err) {
    next(err);
  }
});

serverSectionsRouter.post('/', requirePermission(PERMISSIONS.ManageRooms, 'ManageRooms'), async (req, res, next) => {
  try {
    const parsed = CreateSectionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid section payload'));
      return;
    }
    const serverId = (req.params as { serverId: string }).serverId;
    const section = await prisma.section.create({
      data: {
        id: createId(),
        serverId,
        name: parsed.data.name,
        position: parsed.data.position ?? 0,
      },
    });
    res.status(HTTP_CREATED).json({ section });
  } catch (err) {
    next(err);
  }
});

serverSectionsRouter.delete('/:sectionId', requirePermission(PERMISSIONS.ManageRooms, 'ManageRooms'), async (req, res, next) => {
  try {
    const { serverId, sectionId } = req.params as { serverId: string; sectionId: string };
    await prisma.section.deleteMany({ where: { id: sectionId, serverId } });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

export const serverBansRouter = Router({ mergeParams: true });
serverBansRouter.use(requireAuth, requireServerMember, requirePermission(PERMISSIONS.BanMembers, 'BanMembers'));

serverBansRouter.get('/', async (req, res, next) => {
  try {
    const serverId = (req.params as { serverId: string }).serverId;
    const bans = await prisma.ban.findMany({ where: { serverId }, orderBy: { createdAt: 'desc' } });
    res.json({
      bans: bans.map((b) => ({ ...b, createdAt: b.createdAt.toISOString() })),
    });
  } catch (err) {
    next(err);
  }
});

serverBansRouter.post('/', async (req, res, next) => {
  try {
    const parsed = CreateBanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'userId is required'));
      return;
    }
    const serverId = (req.params as { serverId: string }).serverId;
    const ban = await prisma.ban.upsert({
      where: { serverId_userId: { serverId, userId: parsed.data.userId } },
      create: {
        id: createId(),
        serverId,
        userId: parsed.data.userId,
        reason: parsed.data.reason ?? null,
      },
      update: { reason: parsed.data.reason ?? null },
    });
    await prisma.serverMember.deleteMany({ where: { serverId, userId: parsed.data.userId } });
    await writeAuditLog(serverId, req.authUser!.id, 'member.banned', 'user', parsed.data.userId);
    res.status(HTTP_CREATED).json({ ban: { ...ban, createdAt: ban.createdAt.toISOString() } });
  } catch (err) {
    next(err);
  }
});

serverBansRouter.delete('/:userId', async (req, res, next) => {
  try {
    const { serverId, userId } = req.params as { serverId: string; userId: string };
    await prisma.ban.deleteMany({ where: { serverId, userId } });
    await writeAuditLog(serverId, req.authUser!.id, 'member.unbanned', 'user', userId);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

export const serverAuditLogRouter = Router({ mergeParams: true });
serverAuditLogRouter.use(requireAuth, requireServerMember, requirePermission(PERMISSIONS.ViewAuditLog, 'ViewAuditLog'));

serverAuditLogRouter.get('/', async (req, res, next) => {
  try {
    const serverId = (req.params as { serverId: string }).serverId;
    const rows = await prisma.auditLogEntry.findMany({
      where: { serverId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      entries: rows.map((e) => ({
        id: e.id,
        serverId: e.serverId,
        actorId: e.actorId,
        action: e.action,
        targetType: e.targetType,
        targetId: e.targetId,
        metadata: e.metadata ? (JSON.parse(e.metadata) as Record<string, unknown>) : null,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

export const serverEmojiRouter = Router({ mergeParams: true });
serverEmojiRouter.use(requireAuth, requireServerMember);

serverEmojiRouter.get('/', async (req, res, next) => {
  try {
    const serverId = (req.params as { serverId: string }).serverId;
    const emoji = await prisma.customEmoji.findMany({
      where: { serverId },
      orderBy: { name: 'asc' },
    });
    res.json({
      emoji: emoji.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    });
  } catch (err) {
    next(err);
  }
});

serverEmojiRouter.post('/', requirePermission(PERMISSIONS.ManageEmoji, 'ManageEmoji'), async (req, res, next) => {
  try {
    const parsed = CreateCustomEmojiRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid emoji payload'));
      return;
    }
    const serverId = (req.params as { serverId: string }).serverId;
    const created = await prisma.customEmoji.create({
      data: {
        id: createId(),
        serverId,
        name: parsed.data.name,
        imageUrl: parsed.data.imageUrl,
      },
    });
    res.status(HTTP_CREATED).json({ emoji: { ...created, createdAt: created.createdAt.toISOString() } });
  } catch (err) {
    next(err);
  }
});

serverEmojiRouter.delete('/:emojiId', requirePermission(PERMISSIONS.ManageEmoji, 'ManageEmoji'), async (req, res, next) => {
  try {
    const { serverId, emojiId } = req.params as { serverId: string; emojiId: string };
    await prisma.customEmoji.deleteMany({ where: { id: emojiId, serverId } });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

export const serverMemberModRouter = Router({ mergeParams: true });
serverMemberModRouter.use(requireAuth, requireServerMember);

serverMemberModRouter.patch('/:userId/timeout', requirePermission(PERMISSIONS.TimeoutMembers, 'TimeoutMembers'), async (req, res, next) => {
  try {
    const parsed = TimeoutMemberRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid timeoutUntil'));
      return;
    }
    const { serverId, userId } = req.params as { serverId: string; userId: string };
    await prisma.serverMember.update({
      where: { serverId_userId: { serverId, userId } },
      data: { timeoutUntil: parsed.data.timeoutUntil ? new Date(parsed.data.timeoutUntil) : null },
    });
    await writeAuditLog(serverId, req.authUser!.id, 'member.timeout', 'user', userId);
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

serverMemberModRouter.patch('/:userId/nickname', async (req, res, next) => {
  try {
    const parsed = UpdateNicknameRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid nickname'));
      return;
    }
    const { serverId, userId } = req.params as { serverId: string; userId: string };
    if (userId !== req.authUser!.id) {
      const canManage = await hasMemberPermission(serverId, req.authUser!.id, PERMISSIONS.ManageNicknames);
      if (!canManage) {
        next(new AppError(403, 'FORBIDDEN', 'You do not have permission to change other members nicknames'));
        return;
      }
    }
    await prisma.serverMember.update({
      where: { serverId_userId: { serverId, userId } },
      data: { nickname: parsed.data.nickname },
    });
    res.status(HTTP_NO_CONTENT).send();
  } catch (err) {
    next(err);
  }
});

export const channelOverwritesRouter = Router({ mergeParams: true });
channelOverwritesRouter.use(requireAuth);

channelOverwritesRouter.put('/', async (req, res, next) => {
  try {
    const parsed = UpsertRoomOverwriteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(HTTP_BAD_REQUEST, 'VALIDATION_ERROR', 'Invalid overwrite payload'));
      return;
    }
    const channelId = (req.params as { channelId: string }).channelId;
    const channel = await prisma.channel.findUnique({ where: { id: channelId } });
    if (!channel || !channel.serverId) {
      next(new AppError(HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Room not found'));
      return;
    }
    const canManage = await hasMemberPermission(
      channel.serverId,
      req.authUser!.id,
      PERMISSIONS.ManageRoles,
      channelId,
    );
    if (!canManage) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to edit room overwrites'));
      return;
    }
    const overwrite = await prisma.roomOverwrite.upsert({
      where: {
        channelId_targetType_targetId: {
          channelId,
          targetType: parsed.data.targetType,
          targetId: parsed.data.targetId,
        },
      },
      create: {
        id: createId(),
        channelId,
        targetType: parsed.data.targetType,
        targetId: parsed.data.targetId,
        allow: parsed.data.allow,
        deny: parsed.data.deny,
      },
      update: { allow: parsed.data.allow, deny: parsed.data.deny },
    });
    res.json({ overwrite });
  } catch (err) {
    next(err);
  }
});
