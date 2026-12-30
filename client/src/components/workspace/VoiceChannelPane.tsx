// client/src/components/workspace/VoiceChannelPane.tsx
// Voice/video/screen-share channel UI wired to Socket.IO VOICE_EVENTS signaling.
// Shows participant tiles, speaking indicators, mic/deafen/camera/screen toggles, and clean leave.
// Note: full WebRTC RTP media transport requires mediasoup-client + the running media/ container.

import { useEffect, useState } from 'react';
import {
  VOICE_EVENTS,
  type ChannelPublic,
  type VoiceParticipantState,
} from '@discord/shared';
import { useSocket } from '../../providers/socketContext';

interface VoiceChannelPaneProps {
  channel: ChannelPublic;
  currentUserId: string;
  onLeave?: () => void;
}

export default function VoiceChannelPane({
  channel,
  currentUserId,
  onLeave,
}: VoiceChannelPaneProps) {
  const { socket, isConnected } = useSocket();

  const [joined, setJoined] = useState(false);
  const [participants, setParticipants] = useState<VoiceParticipantState[]>([]);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setJoined(false);
    setParticipants([]);
    setMuted(false);
    setDeafened(false);
    setCameraOn(false);
    setScreenSharing(false);
    setError(null);
  }, [channel.id]);

  useEffect(() => {
    if (!socket) {
      return;
    }

    const onParticipants = (payload: {
      channelId: string;
      participants: VoiceParticipantState[];
    }) => {
      if (payload.channelId !== channel.id) {
        return;
      }
      setParticipants(payload.participants);
    };

    const onSpeaking = (payload: {
      channelId: string;
      userId: string;
      speaking: boolean;
    }) => {
      if (payload.channelId !== channel.id) {
        return;
      }
      setParticipants((prev) =>
        prev.map((p) => (p.userId === payload.userId ? { ...p, speaking: payload.speaking } : p)),
      );
    };

    const onStateUpdated = (payload: {
      channelId: string;
      participant: VoiceParticipantState;
    }) => {
      if (payload.channelId !== channel.id) {
        return;
      }
      setParticipants((prev) =>
        prev.map((p) => (p.userId === payload.participant.userId ? payload.participant : p)),
      );
    };

    socket.on(VOICE_EVENTS.PARTICIPANTS, onParticipants);
    socket.on(VOICE_EVENTS.SPEAKING, onSpeaking);
    socket.on(VOICE_EVENTS.STATE_UPDATED, onStateUpdated);

    return () => {
      socket.off(VOICE_EVENTS.PARTICIPANTS, onParticipants);
      socket.off(VOICE_EVENTS.SPEAKING, onSpeaking);
      socket.off(VOICE_EVENTS.STATE_UPDATED, onStateUpdated);
    };
  }, [socket, channel.id]);

  const handleJoin = () => {
    if (!socket || !isConnected) {
      setError('Socket connection is not ready yet.');
      return;
    }
    setError(null);
    socket.emit(
      VOICE_EVENTS.JOIN,
      { channelId: channel.id },
      (ack?: { ok?: boolean; error?: string; participants?: VoiceParticipantState[] }) => {
        if (ack?.ok === false) {
          setError(ack.error ?? 'Failed to join voice channel.');
          return;
        }
        setJoined(true);
        if (ack?.participants) {
          setParticipants(ack.participants);
        }
      },
    );
  };

  const handleLeave = () => {
    if (socket && joined) {
      socket.emit(VOICE_EVENTS.LEAVE, { channelId: channel.id });
    }
    setJoined(false);
    setCameraOn(false);
    setScreenSharing(false);
    onLeave?.();
  };

  const emitState = (next: Partial<{ muted: boolean; deafened: boolean; cameraOn: boolean; screenSharing: boolean }>) => {
    if (!socket || !joined) {
      return;
    }
    socket.emit(VOICE_EVENTS.STATE, {
      channelId: channel.id,
      ...next,
    });
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-[#1e1f22] text-[#f2f3f5]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#111214] bg-[#2b2d31] px-4">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-sm text-[#949ba4]">
            🔊
          </span>
          <h1 className="text-sm font-semibold">{channel.name}</h1>
        </div>
        <span className="text-xs text-[#949ba4]">
          {participants.length} participant{participants.length === 1 ? '' : 's'}
        </span>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center p-6">
        {error && (
          <div
            role="alert"
            className="mb-4 max-w-md rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        {participants.length === 0 ? (
          <div className="text-center">
            <p className="text-lg font-semibold">Voice channel is quiet</p>
            <p className="mt-1 text-sm text-[#949ba4]">
              Join to connect via Socket.IO signaling and coordinate audio/video/screen share.
            </p>
          </div>
        ) : (
          <div className="grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const isSelf = p.userId === currentUserId;
              return (
                <div
                  key={p.userId}
                  className={`flex h-44 flex-col items-center justify-center rounded-xl border-2 bg-[#2b2d31] p-4 transition ${
                    p.speaking ? 'border-[#23a55a]' : 'border-[#3f4147]'
                  }`}
                >
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#5865f2] text-lg font-bold text-white">
                    {p.username.slice(0, 2).toUpperCase()}
                  </div>
                  <p className="mt-3 text-sm font-semibold">
                    {p.username} {isSelf ? '(you)' : ''}
                  </p>
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1.5 text-[10px] text-[#949ba4]">
                    {p.muted && <span className="rounded bg-[#1e1f22] px-1.5 py-0.5">Muted</span>}
                    {p.deafened && (
                      <span className="rounded bg-[#1e1f22] px-1.5 py-0.5">Deafened</span>
                    )}
                    {p.cameraOn && (
                      <span className="rounded bg-[#23a55a]/20 px-1.5 py-0.5 text-[#23a55a]">
                        Camera
                      </span>
                    )}
                    {p.screenSharing && (
                      <span className="rounded bg-[#5865f2]/25 px-1.5 py-0.5 text-[#a3abff]">
                        Screen
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-6 max-w-md text-center text-[11px] text-[#949ba4]">
          Signaling is wired to the server&apos;s <code className="text-[#dbdee1]">voice:*</code>{' '}
          Socket.IO RPCs. Live WebRTC media transport requires the <code className="text-[#dbdee1]">media/</code>{' '}
          mediasoup SFU container and <code className="text-[#dbdee1]">mediasoup-client</code> installed.
        </p>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-[#111214] bg-[#232428] p-4">
        {!joined ? (
          <button
            type="button"
            onClick={handleJoin}
            className="cursor-pointer rounded-md bg-[#23a55a] px-6 py-2 text-sm font-medium text-white hover:bg-[#1e8e4c]"
          >
            Join Voice
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                emitState({ muted: next });
              }}
              className={`cursor-pointer rounded-md px-4 py-2 text-xs font-medium ${
                muted ? 'bg-[#da373c] text-white' : 'bg-[#313338] text-[#dbdee1] hover:bg-[#404249]'
              }`}
            >
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !deafened;
                setDeafened(next);
                emitState({ deafened: next });
              }}
              className={`cursor-pointer rounded-md px-4 py-2 text-xs font-medium ${
                deafened
                  ? 'bg-[#da373c] text-white'
                  : 'bg-[#313338] text-[#dbdee1] hover:bg-[#404249]'
              }`}
            >
              {deafened ? 'Undeafen' : 'Deafen'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !cameraOn;
                setCameraOn(next);
                emitState({ cameraOn: next });
              }}
              className={`cursor-pointer rounded-md px-4 py-2 text-xs font-medium ${
                cameraOn
                  ? 'bg-[#23a55a] text-white'
                  : 'bg-[#313338] text-[#dbdee1] hover:bg-[#404249]'
              }`}
            >
              {cameraOn ? 'Stop Camera' : 'Camera'}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !screenSharing;
                setScreenSharing(next);
                emitState({ screenSharing: next });
              }}
              className={`cursor-pointer rounded-md px-4 py-2 text-xs font-medium ${
                screenSharing
                  ? 'bg-[#5865f2] text-white'
                  : 'bg-[#313338] text-[#dbdee1] hover:bg-[#404249]'
              }`}
            >
              {screenSharing ? 'Stop Share' : 'Share Screen'}
            </button>
            <button
              type="button"
              onClick={handleLeave}
              className="cursor-pointer rounded-md bg-[#da373c] px-4 py-2 text-xs font-medium text-white hover:bg-[#b82d31]"
            >
              Disconnect
            </button>
          </>
        )}
      </footer>
    </section>
  );
}
