// Service layer for messages: cursor pagination (no OFFSET), single-query author include (no N+1),
// editing (author only), and soft deletion (author or ADMIN+).

import {
  hasPermission,
  type EditMessageRequest,
  type ListMessagesQuery,
  type ListMessagesResponse,
  type MessagePublic,
  type SendMessageRequest,
} from '@discord/shared';
import { emitDomainEventSafely } from '../../events/eventBus.js';
import { createId } from '../../lib/id.js';
import { parseSlashCommand } from '../../lib/mentions.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';
import { getMembershipOrThrow } from '../../middleware/requireServer.js';

const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;

function toMessagePublic(msg: {
  id: string;
  channelId: string;
  authorId: string;
  author: { id: string; username: string; isBot: boolean };
  content: string;
  replyToId: string | null;
  editedAt: Date | null;
  createdAt: Date;
}): MessagePublic {
  return {
    id: msg.id,
    channelId: msg.channelId,
    authorId: msg.authorId,
    author: {
      id: msg.author.id,
      username: msg.author.username,
      isBot: msg.author.isBot,
    },
    content: msg.content,
    replyToId: msg.replyToId,
    editedAt: msg.editedAt ? msg.editedAt.toISOString() : null,
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function listMessages(
  channelId: string,
  userId: string,
  query: ListMessagesQuery,
): Promise<ListMessagesResponse> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: { id: true, serverId: true },
  });
  if (!channel) {
    throw new AppError(HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Channel not found');
  }

  await getMembershipOrThrow(channel.serverId, userId);

  // Uses composite index (channelId, id) with cursor pagination (never OFFSET).
  // `include: { author }` fetches authors in ONE query/join to avoid N+1 queries.
  const rows = await prisma.message.findMany({
    where: {
      channelId,
      deletedAt: null,
      ...(query.before ? { id: { lt: query.before } } : {}),
    },
    orderBy: { id: 'desc' },
    take: query.limit,
    include: {
      author: {
        select: { id: true, username: true, isBot: true },
      },
    },
  });

  const messages = rows.map(toMessagePublic);
  const oldest = messages[messages.length - 1];
  const nextCursor = messages.length === query.limit && oldest ? oldest.id : null;

  return { messages, nextCursor };
}

export async function sendMessage(
  channelId: string,
  authorId: string,
  input: SendMessageRequest,
): Promise<MessagePublic> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: { id: true, serverId: true },
  });
  if (!channel) {
    throw new AppError(HTTP_NOT_FOUND, 'CHANNEL_NOT_FOUND', 'Channel not found');
  }

  await getMembershipOrThrow(channel.serverId, authorId);

  const created = await prisma.message.create({
    data: {
      id: createId(),
      channelId,
      authorId,
      content: input.content,
      replyToId: input.replyToId ?? null,
    },
    include: {
      author: {
        select: { id: true, username: true, isBot: true },
      },
    },
  });

  const message = toMessagePublic(created);
  emitDomainEventSafely({
    type: 'message.created',
    occurredAt: new Date().toISOString(),
    payload: { serverId: channel.serverId, message },
  });

  // If the message starts with `/name args` and matches a registered command, emit command.invoked.
  const slash = parseSlashCommand(input.content);
  if (slash) {
    const registered = await prisma.slashCommand?.findUnique({
      where: {
        serverId_name: {
          serverId: channel.serverId,
          name: slash.name,
        },
      },
      select: { name: true },
    });
    if (registered) {
      emitDomainEventSafely({
        type: 'command.invoked',
        occurredAt: new Date().toISOString(),
        payload: {
          serverId: channel.serverId,
          channelId,
          messageId: message.id,
          invokedByUserId: authorId,
          commandName: registered.name,
          args: slash.args,
        },
      });
    }
  }

  return message;
}

export async function editMessage(
  messageId: string,
  userId: string,
  input: EditMessageRequest,
): Promise<MessagePublic> {
  const existing = await prisma.message.findUnique({
    where: { id: messageId },
    include: { channel: { select: { serverId: true } } },
  });

  if (!existing || existing.deletedAt !== null) {
    throw new AppError(HTTP_NOT_FOUND, 'MESSAGE_NOT_FOUND', 'Message not found');
  }

  await getMembershipOrThrow(existing.channel.serverId, userId);

  if (existing.authorId !== userId) {
    throw new AppError(HTTP_FORBIDDEN, 'FORBIDDEN', 'Only the message author can edit it');
  }

  const updated = await prisma.message.update({
    where: { id: messageId },
    data: { content: input.content, editedAt: new Date() },
    include: {
      author: {
        select: { id: true, username: true, isBot: true },
      },
    },
  });

  const message = toMessagePublic(updated);
  emitDomainEventSafely({
    type: 'message.updated',
    occurredAt: new Date().toISOString(),
    payload: { serverId: existing.channel.serverId, message },
  });
  return message;
}

export async function deleteMessage(messageId: string, userId: string): Promise<void> {
  const existing = await prisma.message.findUnique({
    where: { id: messageId },
    include: { channel: { select: { serverId: true } } },
  });

  if (!existing || existing.deletedAt !== null) {
    throw new AppError(HTTP_NOT_FOUND, 'MESSAGE_NOT_FOUND', 'Message not found');
  }

  const membership = await getMembershipOrThrow(existing.channel.serverId, userId);
  const canDelete =
    existing.authorId === userId || hasPermission(membership.role, 'message:delete_any');

  if (!canDelete) {
    throw new AppError(
      HTTP_FORBIDDEN,
      'FORBIDDEN',
      'Only the author, an admin, or the owner can delete this message',
    );
  }

  // Soft delete preserves the row for auditing and potential undelete later.
  await prisma.message.update({
    where: { id: messageId },
    data: { deletedAt: new Date() },
  });
  emitDomainEventSafely({
    type: 'message.deleted',
    occurredAt: new Date().toISOString(),
    payload: {
      serverId: existing.channel.serverId,
      channelId: existing.channelId,
      messageId,
    },
  });
}
