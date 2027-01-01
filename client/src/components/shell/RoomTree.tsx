// client/src/components/shell/RoomTree.tsx
// Collapsible 260px Room tree showing Space header dropdown (Invite, Settings, Create room,
// Leave, Delete), collapsible Chat/Voice Sections, inline live voice participants with speaking
// rings, and the bottom user strip with avatar, custom status, and Logout.

import {
  ChevronDown,
  ChevronRight,
  Hash,
  LogOut,
  Pencil,
  Plus,
  Settings,
  Trash2,
  UserPlus,
  Volume2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CreateChannelRequestSchema,
  RenameChannelRequestSchema,
  TERMS,
  hasPermission,
  type ChannelPublic,
  type ChannelType,
  type ServerSummary,
  type UserPublic,
  type UserStatusResponse,
  type VoiceParticipantState,
} from '@echosphere/shared';
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Input,
  ScrollArea,
  cn,
} from '../../ui';

interface RoomTreeProps {
  space: ServerSummary | null;
  rooms: ChannelPublic[];
  activeRoomId: string | null;
  participantsByChannel: Map<string, VoiceParticipantState[]>;
  user: UserPublic | null;
  myStatus: UserStatusResponse | null;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (name: string, type: ChannelType) => Promise<void>;
  onRenameRoom: (roomId: string, name: string) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onOpenInvites: () => void;
  onOpenSpaceSettings: () => void;
  onOpenUserSettings?: () => void;
  onOpenStatus: () => void;
  onDeleteSpace: () => Promise<void>;
  onLeaveSpace: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export default function RoomTree({
  space,
  rooms,
  activeRoomId,
  participantsByChannel,
  user,
  myStatus,
  onSelectRoom,
  onCreateRoom,
  onRenameRoom,
  onDeleteRoom,
  onOpenInvites,
  onOpenSpaceSettings,
  onOpenUserSettings = () => undefined,
  onOpenStatus,
  onDeleteSpace,
  onLeaveSpace,
  onLogout,
}: RoomTreeProps) {
  const [textOpen, setTextOpen] = useState(true);
  const [voiceOpen, setVoiceOpen] = useState(true);

  const [creatingType, setCreatingType] = useState<ChannelType | null>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editRoomName, setEditRoomName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const canManageRooms = space ? hasPermission(space.role, 'channel:manage') : false;
  const canManageInvites = space ? hasPermission(space.role, 'invite:manage') : false;
  const canDeleteSpace = space ? hasPermission(space.role, 'server:delete') : false;

  const textRooms = rooms.filter((r) => r.type !== 'VOICE');
  const voiceRooms = rooms.filter((r) => r.type === 'VOICE');

  const handleCreateSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!creatingType) return;
    setActionError(null);
    const parsed = CreateChannelRequestSchema.safeParse({
      name: newRoomName,
      type: creatingType,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Invalid room name.');
      return;
    }
    try {
      await onCreateRoom(parsed.data.name, parsed.data.type);
      setNewRoomName('');
      setCreatingType(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create room.');
    }
  };

  const handleRenameSubmit = async (e: FormEvent<HTMLFormElement>, roomId: string) => {
    e.preventDefault();
    setActionError(null);
    const parsed = RenameChannelRequestSchema.safeParse({ name: editRoomName });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Invalid room name.');
      return;
    }
    try {
      await onRenameRoom(roomId, parsed.data.name);
      setEditingRoomId(null);
      setEditRoomName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to rename room.');
    }
  };

  const renderRoomItem = (room: ChannelPublic) => {
    const isActive = room.id === activeRoomId;
    const isVoice = room.type === 'VOICE';
    const voiceParticipants = isVoice ? (participantsByChannel.get(room.id) ?? []) : [];

    if (editingRoomId === room.id) {
      return (
        <li key={room.id} className="px-1 py-1">
          <form onSubmit={(e) => void handleRenameSubmit(e, room.id)} className="space-y-1.5">
            <Input
              value={editRoomName}
              onChange={(e) => setEditRoomName(e.target.value)}
              autoFocus
              className="h-8 text-xs"
            />
            <div className="flex gap-1.5">
              <Button type="submit" size="sm" className="h-6 px-2 text-[11px]">
                Save
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() => setEditingRoomId(null)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </li>
      );
    }

    return (
      <li key={room.id} className="space-y-0.5">
        <div className="group flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onSelectRoom(room.id)}
            className={cn(
              'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-sm transition duration-150 ease-out',
              isActive
                ? 'bg-surface-2 font-semibold text-text'
                : 'text-text-muted hover:bg-surface-hover hover:text-text',
            )}
          >
            {isVoice ? (
              <Volume2 className="h-4 w-4 shrink-0 opacity-75" />
            ) : (
              <Hash className="h-4 w-4 shrink-0 opacity-75" />
            )}
            <span className="truncate">{room.name}</span>
            {isVoice && voiceParticipants.length > 0 && (
              <Badge variant="success" className="ml-auto px-1.5 py-0 text-[10px]">
                {voiceParticipants.length}
              </Badge>
            )}
          </button>

          {canManageRooms && (
            <div className="hidden shrink-0 items-center group-hover:flex">
              <IconButton
                size="sm"
                label={`Rename ${room.name}`}
                onClick={() => {
                  setEditingRoomId(room.id);
                  setEditRoomName(room.name);
                }}
              >
                <Pencil className="h-3 w-3" />
              </IconButton>
              <IconButton
                size="sm"
                danger
                label={`Delete ${room.name}`}
                onClick={() => void onDeleteRoom(room.id)}
              >
                <Trash2 className="h-3 w-3" />
              </IconButton>
            </div>
          )}
        </div>

        {/* Inline live voice participants with speaking rings */}
        {isVoice && voiceParticipants.length > 0 && (
          <ul className="ml-7 space-y-1 py-1">
            {voiceParticipants.map((p) => (
              <li key={p.userId} className="flex items-center gap-2 text-xs text-text-muted">
                <Avatar name={p.username} size="sm" speaking={p.speaking} className="scale-90" />
                <span className={cn('truncate', p.speaking && 'font-medium text-text')}>
                  {p.username}
                </span>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <aside className="flex h-full w-[260px] shrink-0 flex-col border-r border-border bg-surface-1">
      {space ? (
        <header className="flex h-13 shrink-0 items-center justify-between border-b border-border px-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-[10px] px-2 py-1.5 text-left transition hover:bg-surface-hover"
              >
                <span className="truncate font-display text-[15px] font-semibold text-text">
                  {space.name}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              {canManageInvites && (
                <DropdownMenuItem onSelect={onOpenInvites}>
                  <UserPlus className="h-4 w-4 text-accent-2" />
                  Invite people
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={onOpenSpaceSettings}>
                <Settings className="h-4 w-4 text-text-muted" />
                {TERMS.server} settings
              </DropdownMenuItem>
              {canManageRooms && (
                <DropdownMenuItem onSelect={() => setCreatingType('TEXT')}>
                  <Plus className="h-4 w-4 text-text-muted" />
                  Create {TERMS.channel.toLowerCase()}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {space.role !== 'OWNER' && (
                <DropdownMenuItem danger onSelect={() => void onLeaveSpace()}>
                  <LogOut className="h-4 w-4" />
                  Leave {TERMS.server.toLowerCase()}
                </DropdownMenuItem>
              )}
              {canDeleteSpace && (
                <DropdownMenuItem danger onSelect={() => void onDeleteSpace()}>
                  <Trash2 className="h-4 w-4" />
                  Delete {TERMS.server.toLowerCase()}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
      ) : (
        <header className="flex h-13 shrink-0 items-center border-b border-border px-4">
          <span className="font-display text-[15px] font-semibold text-text">Home</span>
        </header>
      )}

      <ScrollArea className="flex-1 px-2.5 py-3">
        {actionError && (
          <p className="mb-2 rounded-[10px] bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
            {actionError}
          </p>
        )}

        {creatingType && canManageRooms && (
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="mb-3 space-y-2 rounded-[12px] border border-border bg-bg p-2.5"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              New {creatingType === 'VOICE' ? TERMS.voiceChannel : TERMS.textChannel}
            </p>
            <Input
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder={creatingType === 'VOICE' ? 'studio-lounge' : 'general'}
              autoFocus
              className="h-8 text-xs"
            />
            <div className="flex gap-1.5">
              <Button type="submit" size="sm" className="h-7 px-2.5 text-xs">
                Create
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  setCreatingType(null);
                  setNewRoomName('');
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}

        {space ? (
          <div className="space-y-4">
            {/* Chat rooms section */}
            <section>
              <div className="mb-1 flex items-center justify-between px-1.5">
                <button
                  type="button"
                  onClick={() => setTextOpen((v) => !v)}
                  className="flex cursor-pointer items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-text-muted hover:text-text"
                >
                  {textOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  {TERMS.textChannels}
                </button>
                {canManageRooms && (
                  <IconButton
                    size="sm"
                    label={`Create ${TERMS.textChannel.toLowerCase()}`}
                    onClick={() => {
                      setCreatingType('TEXT');
                      setActionError(null);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </IconButton>
                )}
              </div>
              {textOpen && (
                <ul className="space-y-0.5">
                  {textRooms.map(renderRoomItem)}
                  {textRooms.length === 0 && (
                    <li className="px-2.5 py-1 text-xs text-text-muted">No chat rooms yet.</li>
                  )}
                </ul>
              )}
            </section>

            {/* Voice rooms section */}
            <section>
              <div className="mb-1 flex items-center justify-between px-1.5">
                <button
                  type="button"
                  onClick={() => setVoiceOpen((v) => !v)}
                  className="flex cursor-pointer items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-text-muted hover:text-text"
                >
                  {voiceOpen ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  {TERMS.voiceChannels}
                </button>
                {canManageRooms && (
                  <IconButton
                    size="sm"
                    label={`Create ${TERMS.voiceChannel.toLowerCase()}`}
                    onClick={() => {
                      setCreatingType('VOICE');
                      setActionError(null);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </IconButton>
                )}
              </div>
              {voiceOpen && (
                <ul className="space-y-0.5">
                  {voiceRooms.map(renderRoomItem)}
                  {voiceRooms.length === 0 && (
                    <li className="px-2.5 py-1 text-xs text-text-muted">No voice rooms yet.</li>
                  )}
                </ul>
              )}
            </section>
          </div>
        ) : (
          <p className="px-2 text-xs text-text-muted">
            Select a {TERMS.server.toLowerCase()} from the dock or browse your friends and direct
            messages on Home.
          </p>
        )}
      </ScrollArea>

      {/* Bottom signed-in profile strip */}
      <footer className="flex h-14 shrink-0 items-center justify-between gap-2 border-t border-border bg-bg/60 px-2.5">
        <button
          type="button"
          onClick={onOpenStatus}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[10px] px-1.5 py-1 text-left transition hover:bg-surface-hover"
        >
          <Avatar name={user?.username ?? '?'} size="sm" online />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-text">
              {user?.username ?? 'Loading…'}
            </p>
            <p className="truncate text-[11px] text-text-muted">
              {myStatus?.statusText ||
                (myStatus?.activityText
                  ? `${myStatus.activityType ?? 'CUSTOM'} ${myStatus.activityText}`
                  : 'Set status')}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton size="sm" label="Settings" onClick={onOpenUserSettings}>
            <Settings className="h-4 w-4" />
          </IconButton>
          <IconButton size="sm" label="Sign out" onClick={() => void onLogout()}>
            <LogOut className="h-4 w-4" />
          </IconButton>
        </div>
      </footer>
    </aside>
  );
}
