// client/src/stores/voiceStore.ts
// App-level Zustand store owning the active VoiceClient lifecycle.
// Keeping VoiceClient here (outside VoiceChannelPane) guarantees calls survive switching
// rooms and Spaces. Only explicit Leave, logout, or closing the tab tears down the call.

import { create } from 'zustand';
import type { Socket } from 'socket.io-client';
import {
  VOICE_EVENTS,
  type ChannelPublic,
  type MediaKind,
  type MediaSource,
  type VoiceParticipantState,
} from '@echosphere/shared';
import { VoiceClient, type RemoteStreamEntry } from '../lib/voiceClient';

interface VoiceStoreState {
  socket: Socket | null;
  currentUserId: string | null;
  activeChannel: ChannelPublic | null;
  isJoining: boolean;
  joined: boolean;
  participantsByChannel: Map<string, VoiceParticipantState[]>;
  muted: boolean;
  deafened: boolean;
  cameraOn: boolean;
  screenSharing: boolean;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteStreams: RemoteStreamEntry[];
  error: string | null;

  bindSocket: (socket: Socket | null, currentUserId: string | null) => () => void;
  join: (channel: ChannelPublic) => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
  toggleDeafen: () => void;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  clearError: () => void;
}

// Module-level handle to the live WebRTC client so it is never serialized or re-created on render.
let activeClient: VoiceClient | null = null;

export const useVoiceStore = create<VoiceStoreState>((set, get) => ({
  socket: null,
  currentUserId: null,
  activeChannel: null,
  isJoining: false,
  joined: false,
  participantsByChannel: new Map(),
  muted: false,
  deafened: false,
  cameraOn: false,
  screenSharing: false,
  localCameraStream: null,
  localScreenStream: null,
  remoteStreams: [],
  error: null,

  bindSocket: (socket, currentUserId) => {
    set({ socket, currentUserId });
    if (!socket) {
      return () => undefined;
    }

    const onParticipants = (payload: {
      channelId: string;
      participants: VoiceParticipantState[];
    }) => {
      set((state) => {
        const next = new Map(state.participantsByChannel);
        next.set(payload.channelId, payload.participants);
        return { participantsByChannel: next };
      });
    };

    const onSpeaking = (payload: { channelId: string; userId: string; speaking: boolean }) => {
      set((state) => {
        const list = state.participantsByChannel.get(payload.channelId);
        if (!list) {
          return state;
        }
        const next = new Map(state.participantsByChannel);
        next.set(
          payload.channelId,
          list.map((p) => (p.userId === payload.userId ? { ...p, speaking: payload.speaking } : p)),
        );
        return { participantsByChannel: next };
      });
    };

    const onStateUpdated = (payload: {
      channelId: string;
      participant: VoiceParticipantState;
    }) => {
      set((state) => {
        const list = state.participantsByChannel.get(payload.channelId);
        if (!list) {
          return state;
        }
        const next = new Map(state.participantsByChannel);
        next.set(
          payload.channelId,
          list.map((p) => (p.userId === payload.participant.userId ? payload.participant : p)),
        );
        return { participantsByChannel: next };
      });
    };

    const onNewProducer = (payload: {
      channelId: string;
      producerId: string;
      userId: string;
      kind: MediaKind;
      source: MediaSource;
    }) => {
      const state = get();
      if (
        !activeClient ||
        !state.activeChannel ||
        payload.channelId !== state.activeChannel.id ||
        payload.userId === state.currentUserId
      ) {
        return;
      }
      const client = activeClient;
      void client
        .consumeProducer(payload.producerId, payload.userId, payload.source)
        .then(() => {
          if (activeClient === client) {
            set({ remoteStreams: client.getRemoteStreams() });
          }
        })
        .catch((err: unknown) => {
          set({
            error: err instanceof Error ? err.message : 'Failed to receive peer media stream.',
          });
        });
    };

    const onProducerClosed = (payload: { channelId: string; producerId: string }) => {
      const state = get();
      if (!activeClient || !state.activeChannel || payload.channelId !== state.activeChannel.id) {
        return;
      }
      activeClient.closeProducer(payload.producerId);
      set({ remoteStreams: activeClient.getRemoteStreams() });
    };

    socket.on(VOICE_EVENTS.PARTICIPANTS, onParticipants);
    socket.on(VOICE_EVENTS.SPEAKING, onSpeaking);
    socket.on(VOICE_EVENTS.STATE_UPDATED, onStateUpdated);
    socket.on(VOICE_EVENTS.NEW_PRODUCER, onNewProducer);
    socket.on(VOICE_EVENTS.PRODUCER_CLOSED, onProducerClosed);

    return () => {
      socket.off(VOICE_EVENTS.PARTICIPANTS, onParticipants);
      socket.off(VOICE_EVENTS.SPEAKING, onSpeaking);
      socket.off(VOICE_EVENTS.STATE_UPDATED, onStateUpdated);
      socket.off(VOICE_EVENTS.NEW_PRODUCER, onNewProducer);
      socket.off(VOICE_EVENTS.PRODUCER_CLOSED, onProducerClosed);
    };
  },

  join: async (channel) => {
    const { socket, currentUserId, activeChannel, joined } = get();
    if (!socket || !currentUserId) {
      set({ error: 'Connection is not ready yet.' });
      return;
    }

    // Already in this exact voice room — do nothing.
    if (joined && activeChannel?.id === channel.id) {
      return;
    }

    // Switching from another voice room: tear down the previous session cleanly first.
    if (activeClient) {
      activeClient.leave();
      activeClient = null;
    }

    set({
      isJoining: true,
      error: null,
      activeChannel: channel,
      joined: false,
      muted: false,
      deafened: false,
      cameraOn: false,
      screenSharing: false,
      localCameraStream: null,
      localScreenStream: null,
      remoteStreams: [],
    });

    const client = new VoiceClient(socket, channel.id);
    activeClient = client;

    try {
      const { participants, existingProducers } = await client.join();
      if (activeClient !== client) {
        client.leave();
        return;
      }

      set((state) => {
        const nextMap = new Map(state.participantsByChannel);
        nextMap.set(channel.id, participants);
        return {
          joined: true,
          participantsByChannel: nextMap,
        };
      });

      await Promise.all(
        existingProducers
          .filter((p) => p.userId !== currentUserId)
          .map((p) =>
            client.consumeProducer(p.producerId, p.userId, p.source).catch(() => undefined),
          ),
      );
      if (activeClient === client) {
        set({ remoteStreams: client.getRemoteStreams() });
      }

      try {
        await client.startMic();
      } catch {
        set({
          muted: true,
          error: 'Microphone permission denied or unavailable — joined listen-only.',
        });
        socket.emit(VOICE_EVENTS.STATE, { channelId: channel.id, muted: true });
      }
    } catch (err) {
      if (activeClient === client) {
        client.leave();
        activeClient = null;
      }
      set({
        activeChannel: null,
        joined: false,
        error: err instanceof Error ? err.message : 'Failed to join voice room.',
      });
    } finally {
      set({ isJoining: false });
    }
  },

  leave: () => {
    const { activeChannel, currentUserId, participantsByChannel } = get();
    activeClient?.leave();
    activeClient = null;

    // Immediately remove ourselves from the cached participant list for that room because
    // the server calls socket.leave() before broadcasting VOICE_EVENTS.PARTICIPANTS.
    const nextParticipants = new Map(participantsByChannel);
    if (activeChannel && currentUserId) {
      const existing = nextParticipants.get(activeChannel.id);
      if (existing) {
        nextParticipants.set(
          activeChannel.id,
          existing.filter((p) => p.userId !== currentUserId),
        );
      }
    }

    set({
      activeChannel: null,
      isJoining: false,
      joined: false,
      participantsByChannel: nextParticipants,
      muted: false,
      deafened: false,
      cameraOn: false,
      screenSharing: false,
      localCameraStream: null,
      localScreenStream: null,
      remoteStreams: [],
      error: null,
    });
  },

  toggleMute: () => {
    const { muted, socket, activeChannel, joined } = get();
    const next = !muted;
    set({ muted: next });
    activeClient?.setMuted(next);
    if (socket && joined && activeChannel) {
      socket.emit(VOICE_EVENTS.STATE, { channelId: activeChannel.id, muted: next });
    }
  },

  toggleDeafen: () => {
    const { deafened, socket, activeChannel, joined } = get();
    const next = !deafened;
    set({ deafened: next });
    if (socket && joined && activeChannel) {
      socket.emit(VOICE_EVENTS.STATE, { channelId: activeChannel.id, deafened: next });
    }
  },

  toggleCamera: async () => {
    const { cameraOn, socket, activeChannel, joined } = get();
    if (!activeClient || !activeChannel) {
      return;
    }
    set({ error: null });
    if (cameraOn) {
      activeClient.stopCamera();
      set({ localCameraStream: null, cameraOn: false });
      if (socket && joined) {
        socket.emit(VOICE_EVENTS.STATE, { channelId: activeChannel.id, cameraOn: false });
      }
      return;
    }
    try {
      const stream = await activeClient.startCamera();
      set({ localCameraStream: stream, cameraOn: true });
      if (socket && joined) {
        socket.emit(VOICE_EVENTS.STATE, { channelId: activeChannel.id, cameraOn: true });
      }
    } catch (err) {
      set({
        error:
          err instanceof Error ? `Camera unavailable: ${err.message}` : 'Camera permission denied.',
      });
    }
  },

  toggleScreenShare: async () => {
    const { screenSharing, socket, activeChannel, joined } = get();
    if (!activeClient || !activeChannel) {
      return;
    }
    set({ error: null });
    if (screenSharing) {
      activeClient.stopScreenShare();
      set({ localScreenStream: null, screenSharing: false });
      if (socket && joined) {
        socket.emit(VOICE_EVENTS.STATE, { channelId: activeChannel.id, screenSharing: false });
      }
      return;
    }
    try {
      const stream = await activeClient.startScreenShare(() => {
        set({ localScreenStream: null, screenSharing: false });
        const state = get();
        if (state.socket && state.activeChannel) {
          state.socket.emit(VOICE_EVENTS.STATE, {
            channelId: state.activeChannel.id,
            screenSharing: false,
          });
        }
      });
      set({ localScreenStream: stream, screenSharing: true });
      if (socket && joined) {
        socket.emit(VOICE_EVENTS.STATE, { channelId: activeChannel.id, screenSharing: true });
      }
    } catch (err) {
      set({
        error:
          err instanceof Error
            ? `Screen share cancelled or unavailable: ${err.message}`
            : 'Screen share failed.',
      });
    }
  },

  clearError: () => set({ error: null }),
}));
