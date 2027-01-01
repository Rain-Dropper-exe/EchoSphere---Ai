// client/src/components/workspace/VoiceChannelPane.tsx
// Voice/video/screen-share channel UI backed by VoiceClient (mediasoup-client SFU) and Socket.IO.
// Renders live local & remote <video> tiles, <audio autoPlay> streams (muted when deafened),
// speaking rings, and mic/deafen/camera/screen-share controls with clean disconnect teardown.

import { useEffect, useRef, useState } from 'react';
import {
  VOICE_EVENTS,
  type ChannelPublic,
  type MediaKind,
  type MediaSource,
  type VoiceParticipantState,
} from '@discord/shared';
import { VoiceClient, type RemoteStreamEntry } from '../../lib/voiceClient';
import { useSocket } from '../../providers/socketContext';

interface VoiceChannelPaneProps {
  channel: ChannelPublic;
  currentUserId: string;
  onLeave?: () => void;
}

function StreamVideo({
  stream,
  muted,
  label,
}: {
  stream: MediaStream;
  muted?: boolean;
  label: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
      className="h-full w-full rounded-lg bg-black object-cover"
    />
  );
}

function RemoteAudio({ stream, deafened }: { stream: MediaStream; deafened: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.srcObject = stream;
      el.muted = deafened;
    }
  }, [stream, deafened]);

  return <audio ref={audioRef} autoPlay muted={deafened} className="hidden" />;
}

export default function VoiceChannelPane({
  channel,
  currentUserId,
  onLeave,
}: VoiceChannelPaneProps) {
  const { socket, isConnected } = useSocket();
  const voiceClientRef = useRef<VoiceClient | null>(null);

  const [joined, setJoined] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [participants, setParticipants] = useState<VoiceParticipantState[]>([]);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<RemoteStreamEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Teardown active WebRTC session and reset UI when switching channels or unmounting.
  useEffect(() => {
    return () => {
      voiceClientRef.current?.leave();
      voiceClientRef.current = null;
    };
  }, [channel.id]);

  useEffect(() => {
    setJoined(false);
    setIsJoining(false);
    setParticipants([]);
    setMuted(false);
    setDeafened(false);
    setCameraOn(false);
    setScreenSharing(false);
    setLocalCameraStream(null);
    setLocalScreenStream(null);
    setRemoteStreams([]);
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

    const onNewProducer = (payload: {
      channelId: string;
      producerId: string;
      userId: string;
      kind: MediaKind;
      source: MediaSource;
    }) => {
      if (payload.channelId !== channel.id || payload.userId === currentUserId) {
        return;
      }
      const client = voiceClientRef.current;
      if (!client) {
        return;
      }
      void client
        .consumeProducer(payload.producerId, payload.userId, payload.source)
        .then(() => {
          setRemoteStreams(client.getRemoteStreams());
        })
        .catch((err: unknown) => {
          setError(err instanceof Error ? err.message : 'Failed to receive peer media stream.');
        });
    };

    const onProducerClosed = (payload: {
      channelId: string;
      producerId: string;
    }) => {
      if (payload.channelId !== channel.id) {
        return;
      }
      const client = voiceClientRef.current;
      if (!client) {
        return;
      }
      client.closeProducer(payload.producerId);
      setRemoteStreams(client.getRemoteStreams());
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
  }, [socket, channel.id, currentUserId]);

  const emitState = (
    next: Partial<{
      muted: boolean;
      deafened: boolean;
      cameraOn: boolean;
      screenSharing: boolean;
    }>,
  ) => {
    if (!socket || !joined) {
      return;
    }
    socket.emit(VOICE_EVENTS.STATE, {
      channelId: channel.id,
      ...next,
    });
  };

  const handleJoin = async () => {
    if (!socket || !isConnected) {
      setError('Socket connection is not ready yet.');
      return;
    }

    setIsJoining(true);
    setError(null);
    const client = new VoiceClient(socket, channel.id);
    voiceClientRef.current = client;

    try {
      const { participants: initialParticipants, existingProducers } = await client.join();
      setJoined(true);
      setParticipants(initialParticipants);

      // Consume any peers already publishing audio/video/screen.
      await Promise.all(
        existingProducers
          .filter((p) => p.userId !== currentUserId)
          .map((p) =>
            client.consumeProducer(p.producerId, p.userId, p.source).catch(() => undefined),
          ),
      );
      setRemoteStreams(client.getRemoteStreams());

      // Try starting the microphone automatically; allow listen-only if permission is denied.
      try {
        await client.startMic();
      } catch {
        setMuted(true);
        setError('Microphone permission denied or unavailable — joined listen-only.');
        socket.emit(VOICE_EVENTS.STATE, { channelId: channel.id, muted: true });
      }
    } catch (err) {
      client.leave();
      voiceClientRef.current = null;
      setError(err instanceof Error ? err.message : 'Failed to join voice channel.');
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeave = () => {
    voiceClientRef.current?.leave();
    voiceClientRef.current = null;
    setJoined(false);
    setMuted(false);
    setDeafened(false);
    setCameraOn(false);
    setScreenSharing(false);
    setLocalCameraStream(null);
    setLocalScreenStream(null);
    setRemoteStreams([]);
    onLeave?.();
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    voiceClientRef.current?.setMuted(next);
    emitState({ muted: next });
  };

  const handleToggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    emitState({ deafened: next });
  };

  const handleToggleCamera = async () => {
    const client = voiceClientRef.current;
    if (!client) {
      return;
    }
    setError(null);
    if (cameraOn) {
      client.stopCamera();
      setLocalCameraStream(null);
      setCameraOn(false);
      emitState({ cameraOn: false });
      return;
    }
    try {
      const stream = await client.startCamera();
      setLocalCameraStream(stream);
      setCameraOn(true);
      emitState({ cameraOn: true });
    } catch (err) {
      setError(
        err instanceof Error ? `Camera unavailable: ${err.message}` : 'Camera permission denied.',
      );
    }
  };

  const handleToggleScreenShare = async () => {
    const client = voiceClientRef.current;
    if (!client) {
      return;
    }
    setError(null);
    if (screenSharing) {
      client.stopScreenShare();
      setLocalScreenStream(null);
      setScreenSharing(false);
      emitState({ screenSharing: false });
      return;
    }
    try {
      const stream = await client.startScreenShare(() => {
        setLocalScreenStream(null);
        setScreenSharing(false);
        socket?.emit(VOICE_EVENTS.STATE, { channelId: channel.id, screenSharing: false });
      });
      setLocalScreenStream(stream);
      setScreenSharing(true);
      emitState({ screenSharing: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Screen share cancelled or unavailable: ${err.message}`
          : 'Screen share failed.',
      );
    }
  };

  const remoteAudioStreams = remoteStreams.filter((entry) => entry.kind === 'audio');
  const remoteScreenStreams = remoteStreams.filter(
    (entry) => entry.kind === 'video' && entry.source === 'screen',
  );

  const findRemoteCameraStream = (userId: string): MediaStream | null => {
    return (
      remoteStreams.find(
        (entry) => entry.userId === userId && entry.kind === 'video' && entry.source === 'camera',
      )?.stream ?? null
    );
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

      {/* Hidden audio elements play remote peer microphones (muted when deafened). */}
      {remoteAudioStreams.map((entry) => (
        <RemoteAudio key={entry.producerId} stream={entry.stream} deafened={deafened} />
      ))}

      <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-y-auto p-6">
        {error && (
          <div
            role="alert"
            className="max-w-md rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        {(localScreenStream || remoteScreenStreams.length > 0) && (
          <div className="grid w-full max-w-5xl grid-cols-1 gap-3 md:grid-cols-2">
            {localScreenStream && (
              <div className="relative h-64 overflow-hidden rounded-xl border border-[#5865f2] bg-black">
                <StreamVideo stream={localScreenStream} muted label="Your screen share" />
                <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">
                  Your screen
                </span>
              </div>
            )}
            {remoteScreenStreams.map((entry) => {
              const owner = participants.find((p) => p.userId === entry.userId);
              return (
                <div
                  key={entry.producerId}
                  className="relative h-64 overflow-hidden rounded-xl border border-[#3f4147] bg-black"
                >
                  <StreamVideo
                    stream={entry.stream}
                    label={`${owner?.username ?? 'Peer'} screen share`}
                  />
                  <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white">
                    {owner?.username ?? 'Peer'}&apos;s screen
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {participants.length === 0 ? (
          <div className="text-center">
            <p className="text-lg font-semibold">Voice channel is quiet</p>
            <p className="mt-1 text-sm text-[#949ba4]">
              Join to start live WebRTC audio, video, and screen sharing through the mediasoup SFU.
            </p>
          </div>
        ) : (
          <div className="grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const isSelf = p.userId === currentUserId;
              const videoStream = isSelf ? localCameraStream : findRemoteCameraStream(p.userId);

              return (
                <div
                  key={p.userId}
                  className={`relative flex h-44 flex-col items-center justify-center overflow-hidden rounded-xl border-2 bg-[#2b2d31] transition ${
                    p.speaking ? 'border-[#23a55a]' : 'border-[#3f4147]'
                  }`}
                >
                  {videoStream ? (
                    <StreamVideo
                      stream={videoStream}
                      muted={isSelf}
                      label={`${p.username} camera`}
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#5865f2] text-lg font-bold text-white">
                      {p.username.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div
                    className={`${
                      videoStream
                        ? 'absolute bottom-2 left-2 right-2 flex items-center justify-between rounded bg-black/65 px-2 py-1'
                        : 'mt-3 flex flex-col items-center'
                    }`}
                  >
                    <p className="truncate text-xs font-semibold text-white">
                      {p.username} {isSelf ? '(you)' : ''}
                    </p>
                    <div className="flex flex-wrap justify-center gap-1 text-[10px] text-[#949ba4]">
                      {p.muted && (
                        <span className="rounded bg-[#1e1f22] px-1.5 py-0.5 text-[#f27477]">
                          Muted
                        </span>
                      )}
                      {p.deafened && (
                        <span className="rounded bg-[#1e1f22] px-1.5 py-0.5 text-[#f27477]">
                          Deafened
                        </span>
                      )}
                      {p.cameraOn && !videoStream && (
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
                </div>
              );
            })}
          </div>
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-[#111214] bg-[#232428] p-4">
        {!joined ? (
          <button
            type="button"
            disabled={isJoining}
            onClick={() => void handleJoin()}
            className="cursor-pointer rounded-md bg-[#23a55a] px-6 py-2 text-sm font-medium text-white hover:bg-[#1e8e4c] disabled:opacity-60"
          >
            {isJoining ? 'Connecting…' : 'Join Voice'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleToggleMute}
              className={`cursor-pointer rounded-md px-4 py-2 text-xs font-medium ${
                muted ? 'bg-[#da373c] text-white' : 'bg-[#313338] text-[#dbdee1] hover:bg-[#404249]'
              }`}
            >
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={handleToggleDeafen}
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
              onClick={() => void handleToggleCamera()}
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
              onClick={() => void handleToggleScreenShare()}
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
