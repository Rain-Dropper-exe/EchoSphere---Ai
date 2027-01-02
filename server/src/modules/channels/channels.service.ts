// Service layer for channel CRUD and reordering within a server.
// All permission checks run after verifying the caller belongs to the channel's server.

import {
  PERMISSIONS,
  type ChannelPublic,
  type CreateChannelRequest,
  type RenameChannelRequest,
} from '@echosphere/shared';
import { emitDomainEventSafely } from '../../events/eventBus.js';
import { createId } from '../../lib/id.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { hasMemberPermission } from '../../middleware/requireServer.js';

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

function toChannelPublic(ch: {
  id: string;
  serverId: string | null;
  name: string;
  type: string;
  position: number;
  createdAt: Date;
}): ChannelPublic {
  return {
    id: ch.id,
    serverId: ch.serverId ?? '',
    name: ch.name,
    type: ch.type as 'TEXT' | 'VOICE',
    position: ch.position,
    createdAt: ch.createdAt.toISOString(),
  };
}

export async function listChannels(serverId: string): Promise<ChannelPublic[]> {
  const channels = await prisma.channel.findMany({
    where: { serverId },
    orderBy: { position: 'asc' },
  });
  return channels.map(toChannelPublic);
}

export async function createChannel(
  serverId: string,
  input: CreateChannelRequest,
): Promise<ChannelPublic> {
  const lastChannel = await prisma.channel.findFirst({
    where: { serverId },
    orderBy: { position: 'desc' },
    select: { position: true },
  });

  const nextPosition = (lastChannel?.position ?? -1) + 1;
  const created = await prisma.channel.create({
    data: {
      id: createId(),
      serverId,
      name: input.name,
      type: input.type,
      position: nextPosition,
    },
  });

  const channel = toChannelPublic(created);
  emitDomainEventSafely({
    type: 'channel.created',
    occurredAt: new Date().toISOString(),
    payload: { channel },
  });
  return channel;
}

export async function renameChannel(
  channelId: string,
  userId: string,
  input: RenameChannelRequest,
): Promise<ChannelPublic> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: { id: true, serverId: true },
  });
  if (!channel || !channel.serverId) {
    throw new AppError(HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Channel not found');
  }

  const canManage = await hasMemberPermission(
    channel.serverId,
    userId,
    PERMISSIONS.ManageRooms,
    channelId,
  );
  if (!canManage) {
    throw new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'You do not have permission to rename channels');
  }

  const updated = await prisma.channel.update({
    where: { id: channelId },
    data: { name: input.name },
  });

  const updatedChannel = toChannelPublic(updated);
  emitDomainEventSafely({
    type: 'channel.updated',
    occurredAt: new Date().toISOString(),
    payload: { channel: updatedChannel },
  });
  return updatedChannel;
}

export async function reorderChannels(
  serverId: string,
  channelIds: string[],
): Promise<ChannelPublic[]> {
  await prisma.$transaction(
    channelIds.map((id, index) =>
      prisma.channel.updateMany({
        where: { id, serverId },
        data: { position: index },
      }),
    ),
  );
  return listChannels(serverId);
}

export async function deleteChannel(channelId: string, userId: string): Promise<void> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: { id: true, serverId: true },
  });
  if (!channel || !channel.serverId) {
    throw new AppError(HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Channel not found');
  }

  const canManage = await hasMemberPermission(
    channel.serverId,
    userId,
    PERMISSIONS.ManageRooms,
    channelId,
  );
  if (!canManage) {
    throw new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'You do not have permission to delete channels');
  }

  await prisma.channel.delete({ where: { id: channelId } });
  emitDomainEventSafely({
    type: 'channel.deleted',
    occurredAt: new Date().toISOString(),
    payload: { serverId: channel.serverId, channelId },
  });
}
