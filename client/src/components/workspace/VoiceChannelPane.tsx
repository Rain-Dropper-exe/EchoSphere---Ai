// client/src/components/workspace/VoiceChannelPane.tsx
// Voice/video/screen-share room view backed by the app-level useVoiceStore.
// Calls persist across room/Space navigation; this component only displays & controls the active call.

import {
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { TERMS, type ChannelPublic } from '@echosphere/shared';
import { useVoiceStore } from '../../stores/voiceStore';
import { Avatar, Badge, Button, EmptyState, cn } from '../../ui';

interface VoiceChannelPaneProps {
  channel: ChannelPublic;
  currentUserId: string;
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
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      aria-label={label}
      className="h-full w-full rounded-[12px] bg-black object-cover"
    />
  );
}

function RemoteAudio({ stream, deafened }: { stream: MediaStream; deafened: boolean }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.srcObject = stream;
      audioRef.current.muted = deafened;
    }
  }, [stream, deafened]);
  return <audio ref={audioRef} autoPlay muted={deafened} className="hidden" />;
}

export default function VoiceChannelPane({ channel, currentUserId }: VoiceChannelPaneProps) {
  const activeChannel = useVoiceStore((s) => s.activeChannel);
  const joined = useVoiceStore((s) => s.joined);
  const isJoining = useVoiceStore((s) => s.isJoining);
  const participantsByChannel = useVoiceStore((s) => s.participantsByChannel);
  const muted = useVoiceStore((s) => s.muted);
  const deafened = useVoiceStore((s) => s.deafened);
  const cameraOn = useVoiceStore((s) => s.cameraOn);
  const screenSharing = useVoiceStore((s) => s.screenSharing);
  const localCameraStream = useVoiceStore((s) => s.localCameraStream);
  const localScreenStream = useVoiceStore((s) => s.localScreenStream);
  const remoteStreams = useVoiceStore((s) => s.remoteStreams);
  const error = useVoiceStore((s) => s.error);

  const join = useVoiceStore((s) => s.join);
  const leave = useVoiceStore((s) => s.leave);
  const toggleMute = useVoiceStore((s) => s.toggleMute);
  const toggleDeafen = useVoiceStore((s) => s.toggleDeafen);
  const toggleCamera = useVoiceStore((s) => s.toggleCamera);
  const toggleScreenShare = useVoiceStore((s) => s.toggleScreenShare);

  const isInThisRoom = joined && activeChannel?.id === channel.id;
  const participants = participantsByChannel.get(channel.id) ?? [];

  const remoteAudioStreams = isInThisRoom
    ? remoteStreams.filter((entry) => entry.kind === 'audio')
    : [];
  const remoteScreenStreams = isInThisRoom
    ? remoteStreams.filter((entry) => entry.kind === 'video' && entry.source === 'screen')
    : [];

  const findRemoteCameraStream = (userId: string): MediaStream | null => {
    if (!isInThisRoom) return null;
    return (
      remoteStreams.find(
        (entry) => entry.userId === userId && entry.kind === 'video' && entry.source === 'camera',
      )?.stream ?? null
    );
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-bg">
      {remoteAudioStreams.map((entry) => (
        <RemoteAudio key={entry.producerId} stream={entry.stream} deafened={deafened} />
      ))}

      <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-6">
        {error && (
          <div
            role="alert"
            className="max-w-md rounded-[12px] border border-danger/40 bg-danger-soft px-4 py-2.5 text-sm text-danger"
          >
            {error}
          </div>
        )}

        {(isInThisRoom && (localScreenStream || remoteScreenStreams.length > 0)) && (
          <div className="grid w-full max-w-5xl grid-cols-1 gap-3 md:grid-cols-2">
            {localScreenStream && (
              <div className="relative h-64 overflow-hidden rounded-[14px] border border-accent bg-black shadow-elevated">
                <StreamVideo stream={localScreenStream} muted label="Your screen share" />
                <Badge variant="accent" className="absolute bottom-2.5 left-2.5">
                  Your screen
                </Badge>
              </div>
            )}
            {remoteScreenStreams.map((entry) => {
              const owner = participants.find((p) => p.userId === entry.userId);
              return (
                <div
                  key={entry.producerId}
                  className="relative h-64 overflow-hidden rounded-[14px] border border-border bg-black shadow-elevated"
                >
                  <StreamVideo
                    stream={entry.stream}
                    label={`${owner?.username ?? 'Peer'} screen share`}
                  />
                  <Badge className="absolute bottom-2.5 left-2.5">
                    {owner?.username ?? 'Peer'}&apos;s screen
                  </Badge>
                </div>
              );
            })}
          </div>
        )}

        {participants.length === 0 ? (
          <EmptyState
            icon={<Volume2 className="h-6 w-6" />}
            title={`${channel.name} is quiet`}
            description={`Join this ${TERMS.voiceChannel.toLowerCase()} to talk, share video, or present your screen. Your call stays active while you browse other rooms.`}
            action={
              !isInThisRoom && (
                <Button variant="teal" size="lg" loading={isJoining} onClick={() => void join(channel)}>
                  {isJoining ? 'Connecting…' : `Join ${TERMS.voiceChannel}`}
                </Button>
              )
            }
          />
        ) : (
          <div className="grid w-full max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const isSelf = p.userId === currentUserId;
              const videoStream = isSelf && isInThisRoom ? localCameraStream : findRemoteCameraStream(p.userId);

              return (
                <div
                  key={p.userId}
                  className={cn(
                    'relative flex h-48 flex-col items-center justify-center overflow-hidden rounded-[14px] border border-border bg-surface-1 p-4 shadow-soft transition',
                    p.speaking && 'es-speaking-ring border-success',
                  )}
                >
                  {videoStream ? (
                    <StreamVideo
                      stream={videoStream}
                      muted={isSelf}
                      label={`${p.username} camera`}
                    />
                  ) : (
                    <Avatar name={p.username} size="xl" speaking={p.speaking} />
                  )}

                  <div
                    className={cn(
                      'flex flex-wrap items-center justify-center gap-1.5',
                      videoStream
                        ? 'absolute bottom-2.5 left-2.5 right-2.5 justify-between rounded-[10px] bg-black/65 px-2.5 py-1 text-white'
                        : 'mt-3',
                    )}
                  >
                    <span className="truncate text-sm font-semibold">
                      {p.username} {isSelf ? '(you)' : ''}
                    </span>
                    <div className="flex gap-1">
                      {p.muted && <Badge variant="danger">Muted</Badge>}
                      {p.deafened && <Badge variant="danger">Deafened</Badge>}
                      {p.screenSharing && <Badge variant="accent">Screen</Badge>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Room controls footer */}
      <footer className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-t border-border bg-surface-1 p-3.5">
        {!isInThisRoom ? (
          <Button variant="teal" loading={isJoining} onClick={() => void join(channel)}>
            {isJoining ? 'Connecting…' : `Join ${channel.name}`}
          </Button>
        ) : (
          <>
            <Button variant={muted ? 'danger' : 'secondary'} size="sm" onClick={toggleMute}>
              {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {muted ? 'Unmute' : 'Mute'}
            </Button>
            <Button variant={deafened ? 'danger' : 'secondary'} size="sm" onClick={toggleDeafen}>
              {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
              {deafened ? 'Undeafen' : 'Deafen'}
            </Button>
            <Button
              variant={cameraOn ? 'teal' : 'secondary'}
              size="sm"
              onClick={() => void toggleCamera()}
            >
              {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              {cameraOn ? 'Stop Camera' : 'Camera'}
            </Button>
            <Button
              variant={screenSharing ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => void toggleScreenShare()}
            >
              <MonitorUp className="h-4 w-4" />
              {screenSharing ? 'Stop Share' : 'Share Screen'}
            </Button>
            <Button variant="danger" size="sm" onClick={leave}>
              <PhoneOff className="h-4 w-4" />
              Leave
            </Button>
          </>
        )}
      </footer>
    </section>
  );
}
