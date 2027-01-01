// client/src/components/shell/CallBar.tsx
// Floating voice call pill centered at the bottom of the Canvas whenever the user is in a call.
// Stays mounted across room and Space navigation so calls are never dropped accidentally.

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
import { useVoiceStore } from '../../stores/voiceStore';
import { IconButton, cn } from '../../ui';

interface CallBarProps {
  activeViewRoomId?: string | null;
  onFocusCallRoom: (channelId: string, serverId: string) => void;
}

export default function CallBar({ activeViewRoomId, onFocusCallRoom }: CallBarProps) {
  const activeChannel = useVoiceStore((s) => s.activeChannel);
  const joined = useVoiceStore((s) => s.joined);
  const muted = useVoiceStore((s) => s.muted);
  const deafened = useVoiceStore((s) => s.deafened);
  const cameraOn = useVoiceStore((s) => s.cameraOn);
  const screenSharing = useVoiceStore((s) => s.screenSharing);
  const toggleMute = useVoiceStore((s) => s.toggleMute);
  const toggleDeafen = useVoiceStore((s) => s.toggleDeafen);
  const toggleCamera = useVoiceStore((s) => s.toggleCamera);
  const toggleScreenShare = useVoiceStore((s) => s.toggleScreenShare);
  const leave = useVoiceStore((s) => s.leave);

  // Hide CallBar when the user is already viewing the active voice room (prevents overlapping its controls).
  if (!joined || !activeChannel || activeViewRoomId === activeChannel.id) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Active voice call"
      className="fixed bottom-18 md:bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-surface-1 px-3 py-1.5 shadow-overlay"
    >
      <button
        type="button"
        onClick={() => onFocusCallRoom(activeChannel.id, activeChannel.serverId)}
        className="flex cursor-pointer items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold text-success transition hover:bg-surface-hover"
      >
        <Volume2 className="h-3.5 w-3.5" />
        <span className="max-w-[120px] truncate">{activeChannel.name}</span>
      </button>

      <div className="mx-0.5 h-5 w-px bg-border" />

      <IconButton
        size="sm"
        label={muted ? 'Unmute microphone' : 'Mute microphone'}
        onClick={toggleMute}
        className={cn('rounded-full', muted && 'bg-danger-soft text-danger')}
      >
        {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </IconButton>

      <IconButton
        size="sm"
        label={deafened ? 'Undeafen audio' : 'Deafen audio'}
        onClick={toggleDeafen}
        className={cn('rounded-full', deafened && 'bg-danger-soft text-danger')}
      >
        {deafened ? <HeadphoneOff className="h-4 w-4" /> : <Headphones className="h-4 w-4" />}
      </IconButton>

      <IconButton
        size="sm"
        label={cameraOn ? 'Turn off camera' : 'Turn on camera'}
        onClick={() => void toggleCamera()}
        className={cn('rounded-full', cameraOn && 'bg-success-soft text-success')}
      >
        {cameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
      </IconButton>

      <IconButton
        size="sm"
        label={screenSharing ? 'Stop sharing screen' : 'Share screen'}
        onClick={() => void toggleScreenShare()}
        className={cn('rounded-full', screenSharing && 'bg-accent-soft text-accent')}
      >
        <MonitorUp className="h-4 w-4" />
      </IconButton>

      <IconButton
        size="sm"
        label="Leave call"
        onClick={leave}
        className="rounded-full bg-danger text-white hover:brightness-105 hover:text-white"
      >
        <PhoneOff className="h-4 w-4" />
      </IconButton>
    </div>
  );
}
