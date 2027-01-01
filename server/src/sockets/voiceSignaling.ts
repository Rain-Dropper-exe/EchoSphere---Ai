// Socket.IO voice signaling handlers bridging clients to the standalone mediasoup `media/` service.
// Zero audio/video bytes flow through this server â€” only small JSON signaling RPCs.

import {
  VOICE_EVENTS,
  VoiceConnectTransportPayloadSchema,
  VoiceConsumePayloadSchema,
  VoiceCreateTransportPayloadSchema,
  VoiceJoinPayloadSchema,
  VoiceProducePayloadSchema,
  VoiceResumePayloadSchema,
  VoiceStateUpdatePayloadSchema,
  type VoiceParticipantState,
} from '@echosphere/shared';
import type { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../lib/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import type { AuthenticatedUser } from '../middleware/requireAuth.js';

// Lightweight in-memory participant registry for fast `voice:participants` broadcasts.
export class VoiceRoomRegistry {
  private readonly rooms = new Map<string, Map<string, VoiceParticipantState>>();
  private readonly userChannel = new Map<string, string>(); // userId -> channelId

  join(channelId: string, participant: VoiceParticipantState): VoiceParticipantState[] {
    const previousChannel = this.userChannel.get(participant.userId);
    if (previousChannel && previousChannel !== channelId) {
      this.leave(previousChannel, participant.userId);
    }

    let room = this.rooms.get(channelId);
    if (!room) {
      room = new Map();
      this.rooms.set(channelId, room);
    }
    room.set(participant.userId, participant);
    this.userChannel.set(participant.userId, channelId);
    return Array.from(room.values());
  }

  updateState(
    channelId: string,
    userId: string,
    patch: Partial<Pick<VoiceParticipantState, 'muted' | 'deafened' | 'cameraOn' | 'screenSharing' | 'speaking'>>,
  ): VoiceParticipantState | null {
    const participant = this.rooms.get(channelId)?.get(userId);
    if (!participant) return null;
    const updated: VoiceParticipantState = { ...participant, ...patch };
    this.rooms.get(channelId)?.set(userId, updated);
    return updated;
  }

  leave(channelId: string, userId: string): VoiceParticipantState[] {
    const room = this.rooms.get(channelId);
    if (room) {
      room.delete(userId);
      if (room.size === 0) {
        this.rooms.delete(channelId);
      }
    }
    if (this.userChannel.get(userId) === channelId) {
      this.userChannel.delete(userId);
    }
    return this.getParticipants(channelId);
  }

  leaveAll(userId: string): { channelId: string | null; participants: VoiceParticipantState[] } {
    const channelId = this.userChannel.get(userId) ?? null;
    if (!channelId) return { channelId: null, participants: [] };
    return { channelId, participants: this.leave(channelId, userId) };
  }

  getParticipants(channelId: string): VoiceParticipantState[] {
    return Array.from(this.rooms.get(channelId)?.values() ?? []);
  }
}

export const voiceRegistry = new VoiceRoomRegistry();

const voiceRoomName = (channelId: string) => `voice:${channelId}`;

async function callMediaService<T = unknown>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${env.MEDIA_SERVICE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Media-Secret': env.MEDIA_INTERNAL_SECRET,
    },
    body: JSON.stringify(body),
  });
  if (res.status === 204) {
    return undefined as T;
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Media service error (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

async function verifyVoiceChannelMembership(channelId: string, userId: string): Promise<boolean> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: { id: true, serverId: true, type: true },
  });
  if (!channel || !channel.serverId || channel.type !== 'VOICE') {
    return false;
  }
  const member = await prisma.serverMember.findUnique({
    where: { serverId_userId: { serverId: channel.serverId, userId } },
    select: { role: true },
  });
  return member !== null;
}

export function registerVoiceHandlers(
  io: SocketIOServer,
  socket: Socket,
  authUser: AuthenticatedUser,
): void {
  const leaveCurrentVoiceRoom = async (channelId: string): Promise<void> => {
    await socket.leave(voiceRoomName(channelId));
    const participants = voiceRegistry.leave(channelId, authUser.id);

    try {
      const result = await callMediaService<{ closedProducerIds: string[] }>(
        `/internal/rooms/${channelId}/leave`,
        { userId: authUser.id },
      );
      for (const producerId of result.closedProducerIds) {
        io.to(voiceRoomName(channelId)).emit(VOICE_EVENTS.PRODUCER_CLOSED, {
          channelId,
          producerId,
          userId: authUser.id,
        });
      }
    } catch (err) {
      logger.warn({ err, channelId, userId: authUser.id }, 'Media leave call failed');
    }

    io.to(voiceRoomName(channelId)).emit(VOICE_EVENTS.PARTICIPANTS, {
      channelId,
      participants,
    });
    // Also notify the leaving socket directly since socket.leave() already ran above.
    socket.emit(VOICE_EVENTS.PARTICIPANTS, {
      channelId,
      participants,
    });
  };

  socket.on(VOICE_EVENTS.JOIN, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceJoinPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
      return;
    }

    const allowed = await verifyVoiceChannelMembership(parsed.data.channelId, authUser.id);
    if (!allowed) {
      ack?.({ ok: false, error: 'FORBIDDEN' });
      return;
    }

    try {
      const mediaRes = await callMediaService<{
        rtpCapabilities: Record<string, unknown>;
        existingProducers: Array<{ producerId: string; userId: string; kind: string; source: string }>;
      }>(`/internal/rooms/${parsed.data.channelId}/join`, { userId: authUser.id });

      await socket.join(voiceRoomName(parsed.data.channelId));
      const participants = voiceRegistry.join(parsed.data.channelId, {
        userId: authUser.id,
        username: authUser.username,
        muted: false,
        deafened: false,
        cameraOn: false,
        screenSharing: false,
        speaking: false,
      });

      io.to(voiceRoomName(parsed.data.channelId)).emit(VOICE_EVENTS.PARTICIPANTS, {
        channelId: parsed.data.channelId,
        participants,
      });

      ack?.({ ok: true, ...mediaRes, participants });
    } catch (err) {
      logger.warn({ err }, 'voice:join failed');
      ack?.({ ok: false, error: 'MEDIA_UNAVAILABLE' });
    }
  });

  socket.on(VOICE_EVENTS.LEAVE, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceJoinPayloadSchema.safeParse(raw);
    if (!parsed.success) return;
    await leaveCurrentVoiceRoom(parsed.data.channelId);
    ack?.({ ok: true });
  });

  socket.on(VOICE_EVENTS.CREATE_TRANSPORT, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceCreateTransportPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      const transport = await callMediaService(`/internal/rooms/${parsed.data.channelId}/transports`, {
        userId: authUser.id,
        direction: parsed.data.direction,
      });
      ack?.({ ok: true, transport });
    } catch (err) {
      logger.warn({ err }, 'voice:create-transport failed');
      ack?.({ ok: false, error: 'MEDIA_ERROR' });
    }
  });

  socket.on(VOICE_EVENTS.CONNECT_TRANSPORT, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceConnectTransportPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      await callMediaService(
        `/internal/rooms/${parsed.data.channelId}/transports/${parsed.data.transportId}/connect`,
        {
          userId: authUser.id,
          dtlsParameters: parsed.data.dtlsParameters,
        },
      );
      ack?.({ ok: true });
    } catch (err) {
      logger.warn({ err }, 'voice:connect-transport failed');
      ack?.({ ok: false, error: 'MEDIA_ERROR' });
    }
  });

  socket.on(VOICE_EVENTS.PRODUCE, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceProducePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      const result = await callMediaService<{ id: string }>(
        `/internal/rooms/${parsed.data.channelId}/produce`,
        {
          userId: authUser.id,
          transportId: parsed.data.transportId,
          kind: parsed.data.kind,
          rtpParameters: parsed.data.rtpParameters,
          source: parsed.data.source,
        },
      );
      socket.to(voiceRoomName(parsed.data.channelId)).emit(VOICE_EVENTS.NEW_PRODUCER, {
        channelId: parsed.data.channelId,
        producerId: result.id,
        userId: authUser.id,
        kind: parsed.data.kind,
        source: parsed.data.source,
      });
      ack?.({ ok: true, id: result.id });
    } catch (err) {
      logger.warn({ err }, 'voice:produce failed');
      ack?.({ ok: false, error: 'MEDIA_ERROR' });
    }
  });

  socket.on(VOICE_EVENTS.CONSUME, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceConsumePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      const consumer = await callMediaService(`/internal/rooms/${parsed.data.channelId}/consume`, {
        userId: authUser.id,
        transportId: parsed.data.transportId,
        producerId: parsed.data.producerId,
        rtpCapabilities: parsed.data.rtpCapabilities,
      });
      ack?.({ ok: true, consumer });
    } catch (err) {
      logger.warn({ err }, 'voice:consume failed');
      ack?.({ ok: false, error: 'MEDIA_ERROR' });
    }
  });

  socket.on(VOICE_EVENTS.RESUME, async (raw: unknown, ack?: (res: unknown) => void) => {
    const parsed = VoiceResumePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      ack?.({ ok: false, error: 'INVALID_PAYLOAD' });
      return;
    }
    try {
      await callMediaService(
        `/internal/rooms/${parsed.data.channelId}/consumers/${parsed.data.consumerId}/resume`,
        { userId: authUser.id },
      );
      ack?.({ ok: true });
    } catch (err) {
      logger.warn({ err }, 'voice:resume failed');
      ack?.({ ok: false, error: 'MEDIA_ERROR' });
    }
  });

  socket.on(VOICE_EVENTS.STATE, (raw: unknown) => {
    const parsed = VoiceStateUpdatePayloadSchema.safeParse(raw);
    if (!parsed.success) return;
    const updated = voiceRegistry.updateState(parsed.data.channelId, authUser.id, {
      ...(parsed.data.muted !== undefined ? { muted: parsed.data.muted } : {}),
      ...(parsed.data.deafened !== undefined ? { deafened: parsed.data.deafened } : {}),
      ...(parsed.data.cameraOn !== undefined ? { cameraOn: parsed.data.cameraOn } : {}),
      ...(parsed.data.screenSharing !== undefined
        ? { screenSharing: parsed.data.screenSharing }
        : {}),
    });
    if (updated) {
      io.to(voiceRoomName(parsed.data.channelId)).emit(VOICE_EVENTS.STATE_UPDATED, {
        channelId: parsed.data.channelId,
        participant: updated,
      });
    }
  });

  // Clean up voice room membership automatically if the tab closes mid-call.
  socket.on('disconnect', () => {
    const { channelId } = voiceRegistry.leaveAll(authUser.id);
    if (channelId) {
      void callMediaService(`/internal/rooms/${channelId}/leave`, { userId: authUser.id }).catch(
        (err: unknown) => logger.warn({ err, channelId }, 'Disconnect media cleanup failed'),
      );
      io.to(voiceRoomName(channelId)).emit(VOICE_EVENTS.PARTICIPANTS, {
        channelId,
        participants: voiceRegistry.getParticipants(channelId),
      });
    }
  });
}
