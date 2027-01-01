// client/src/components/shell/RoomPillStrip.tsx
// Horizontal scrollable pill bar below StudioHeader displaying Chat rooms and Voice rooms.
// SAFETY: tapping a room pill ONLY navigates/joins — ZERO inline edit/delete trash icons!
// Room management (rename/delete with confirmation) lives exclusively in Space Settings -> Rooms.

import { Hash, Home, Plus, Settings, UserPlus, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CreateChannelRequestSchema,
  TERMS,
  hasPermission,
  type ChannelPublic,
  type ChannelType,
  type ServerSummary,
  type VoiceParticipantState,
} from '@echosphere/shared';
import { Avatar, Button, Input, Popover, PopoverContent, PopoverTrigger, cn } from '../../ui';

interface RoomPillStripProps {
  space: ServerSummary | null;
  rooms: ChannelPublic[];
  activeRoomId: string | null;
  isHomeRoute: boolean;
  participantsByChannel: Map<string, VoiceParticipantState[]>;
  onGoHome: () => void;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (name: string, type: ChannelType) => Promise<void>;
  onOpenInvites: () => void;
  onOpenSpaceSettings: (tab?: string) => void;
}

export default function RoomPillStrip({
  space,
  rooms,
  activeRoomId,
  isHomeRoute,
  participantsByChannel,
  onGoHome,
  onSelectRoom,
  onCreateRoom,
  onOpenInvites,
  onOpenSpaceSettings,
}: RoomPillStripProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomType, setNewRoomType] = useState<ChannelType>('TEXT');
  const [createError, setCreateError] = useState<string | null>(null);

  const canManageRooms = space ? hasPermission(space.role, 'channel:manage') : false;
  const canManageInvites = space ? hasPermission(space.role, 'invite:manage') : false;

  const textRooms = rooms.filter((r) => r.type !== 'VOICE');
  const voiceRooms = rooms.filter((r) => r.type === 'VOICE');

  const handleCreateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError(null);
    const parsed = CreateChannelRequestSchema.safeParse({
      name: newRoomName,
      type: newRoomType,
    });
    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? 'Invalid room name.');
      return;
    }
    try {
      await onCreateRoom(parsed.data.name, parsed.data.type);
      setNewRoomName('');
      setCreateOpen(false);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create room.');
    }
  };

  if (!space || isHomeRoute) {
    return null;
  }

  return (
    <nav
      aria-label="Rooms"
      className="flex shrink-0 items-center justify-between gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {/* Quick return to Home */}
        <button
          type="button"
          aria-label="Home"
          onClick={onGoHome}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface-1 px-3 text-xs font-medium text-text-muted transition hover:border-accent/40 hover:text-text"
        >
          <Home className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Home</span>
        </button>

        {textRooms.length > 0 && <div className="mx-1 h-4 w-px shrink-0 bg-border" />}

        {/* Chat room pills — safe navigation only, zero delete buttons */}
        {textRooms.map((room) => {
          const active = room.id === activeRoomId;
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelectRoom(room.id)}
              className={cn(
                'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition duration-150',
                active
                  ? 'border-accent bg-accent text-accent-ink font-semibold shadow-pill'
                  : 'border-border bg-surface-1 text-text-muted hover:border-accent/40 hover:bg-surface-2 hover:text-text',
              )}
            >
              <Hash className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span>{room.name}</span>
            </button>
          );
        })}

        {voiceRooms.length > 0 && <div className="mx-1 h-4 w-px shrink-0 bg-border" />}

        {/* Voice room pills — live green pulse & participant stack, ZERO inline delete trap */}
        {voiceRooms.map((room) => {
          const active = room.id === activeRoomId;
          const participants = participantsByChannel.get(room.id) ?? [];
          const hasLive = participants.length > 0;
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelectRoom(room.id)}
              className={cn(
                'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition duration-150',
                active
                  ? 'border-success bg-success-soft font-semibold text-success shadow-pill'
                  : hasLive
                    ? 'border-success/50 bg-success-soft/70 text-success hover:bg-success-soft'
                    : 'border-border bg-surface-1 text-text-muted hover:border-success/40 hover:bg-surface-2 hover:text-text',
              )}
            >
              <span className="relative flex items-center justify-center">
                <Volume2 className="h-3.5 w-3.5 shrink-0" />
                {hasLive && (
                  <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-success ring-2 ring-surface-1 animate-pulse" />
                )}
              </span>
              <span>{room.name}</span>
              {hasLive && (
                <span className="ml-0.5 flex items-center -space-x-1.5">
                  {participants.slice(0, 3).map((p) => (
                    <Avatar
                      key={p.userId}
                      name={p.username}
                      size="sm"
                      speaking={p.speaking}
                      className="h-4.5 w-4.5 text-[8px] ring-1 ring-surface-1"
                    />
                  ))}
                  {participants.length > 3 && (
                    <span className="ml-2 rounded-full bg-success px-1.5 text-[10px] font-bold text-[#07211d]">
                      +{participants.length - 3}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Right side: Admin-only safe room management & invites */}
      <div className="flex shrink-0 items-center gap-1.5">
        {canManageRooms && (
          <Popover open={createOpen} onOpenChange={setCreateOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`New ${TERMS.channel.toLowerCase()}`}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-dashed border-border bg-surface-1 px-3 text-xs font-medium text-text-muted transition hover:border-accent hover:text-accent"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New {TERMS.channel}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-3">
              <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-3">
                <p className="font-display text-sm font-semibold text-text">
                  Create a {TERMS.channel.toLowerCase()}
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewRoomType('TEXT')}
                    className={cn(
                      'flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border py-1.5 text-xs font-medium transition',
                      newRoomType === 'TEXT'
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border bg-bg text-text-muted hover:text-text',
                    )}
                  >
                    <Hash className="h-3.5 w-3.5" /> Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRoomType('VOICE')}
                    className={cn(
                      'flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] border py-1.5 text-xs font-medium transition',
                      newRoomType === 'VOICE'
                        ? 'border-success bg-success-soft text-success'
                        : 'border-border bg-bg text-text-muted hover:text-text',
                    )}
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Voice
                  </button>
                </div>
                <Input
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder={newRoomType === 'VOICE' ? 'studio-lounge' : 'project-updates'}
                  autoFocus
                  className="h-9 text-xs"
                />
                {createError && <p className="text-xs text-danger">{createError}</p>}
                <div className="flex justify-end gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Create
                  </Button>
                </div>
              </form>
            </PopoverContent>
          </Popover>
        )}

        {canManageInvites && (
          <button
            type="button"
            onClick={onOpenInvites}
            className="hidden h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border bg-surface-1 px-3 text-xs font-medium text-text-muted transition hover:border-accent-2/60 hover:text-accent-2 sm:inline-flex"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenSpaceSettings(canManageRooms ? 'rooms' : 'overview')}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-border bg-surface-1 px-2.5 text-xs font-medium text-text-muted transition hover:border-accent/40 hover:text-text"
          title={`${TERMS.server} settings`}
        >
          <Settings className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Manage</span>
        </button>
      </div>
    </nav>
  );
}
