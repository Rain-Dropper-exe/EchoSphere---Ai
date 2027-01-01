// client/src/components/shell/ContextSidebar.tsx
// Contextual 252px left sidebar directly below the Chrome-style Space Tabs header.
// - Inside a Space: lists all Chat Rooms and Voice Rooms (collapsible, inline voice participants,
//   ZERO inline delete/edit hover traps — room management lives safely in Manage -> Rooms).
// - On Home / DMs: lists Direct Messages and Friends right on the left, with a bold Teal Add Friend button.

import {
  ChevronDown,
  ChevronRight,
  Hash,
  LogOut,
  MessageSquare,
  Plus,
  Settings,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  CreateChannelRequestSchema,
  TERMS,
  hasPermission,
  type ChannelPublic,
  type ChannelType,
  type DmChannelPublic,
  type FriendshipItem,
  type ServerSummary,
  type UserPublic,
  type UserStatusResponse,
  type VoiceParticipantState,
} from '@echosphere/shared';
import { createDmApi, listFriendsApi } from '../../lib/v6Api';
import {
  Avatar,
  Badge,
  Button,
  IconButton,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollArea,
  cn,
  toast,
} from '../../ui';

interface ContextSidebarProps {
  mode: 'space' | 'home';
  space: ServerSummary | null;
  rooms: ChannelPublic[];
  dms: DmChannelPublic[];
  activeRoomId: string | null;
  participantsByChannel: Map<string, VoiceParticipantState[]>;
  friendsRefreshSignal?: number;
  user: UserPublic | null;
  myStatus: UserStatusResponse | null;
  onSelectRoom: (roomId: string) => void;
  onSelectDm: (dm: DmChannelPublic) => void;
  onCreateRoom: (name: string, type: ChannelType) => Promise<void>;
  onOpenAddFriend: () => void;
  onOpenInvites: () => void;
  onOpenSpaceSettings: (tab?: string) => void;
  onOpenUserSettings: () => void;
  onOpenStatus: () => void;
  onLogout: () => Promise<void>;
}

export default function ContextSidebar({
  mode,
  space,
  rooms,
  dms,
  activeRoomId,
  participantsByChannel,
  friendsRefreshSignal = 0,
  user,
  myStatus,
  onSelectRoom,
  onSelectDm,
  onCreateRoom,
  onOpenAddFriend,
  onOpenInvites,
  onOpenSpaceSettings,
  onOpenUserSettings,
  onOpenStatus,
  onLogout,
}: ContextSidebarProps) {
  const [textOpen, setTextOpen] = useState(true);
  const [voiceOpen, setVoiceOpen] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomType, setNewRoomType] = useState<ChannelType>('TEXT');
  const [createError, setCreateError] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (mode !== 'home') return;
    let active = true;
    void listFriendsApi()
      .then((res) => {
        if (!active) return;
        setFriends(res.friends);
        setPendingCount(res.pending.length);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mode, friendsRefreshSignal]);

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

  const handleStartDm = async (friendUserId: string) => {
    try {
      const dm = await createDmApi({ recipientUserIds: [friendUserId] });
      onSelectDm(dm);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open direct message.');
    }
  };

  const renderRoomItem = (room: ChannelPublic) => {
    const isActive = room.id === activeRoomId;
    const isVoice = room.type === 'VOICE';
    const voiceParticipants = isVoice ? (participantsByChannel.get(room.id) ?? []) : [];

    return (
      <li key={room.id} className="space-y-0.5">
        {/* Safe tap target ONLY — ZERO inline edit/delete trash icons! */}
        <button
          type="button"
          onClick={() => onSelectRoom(room.id)}
          className={cn(
            'flex w-full cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-1.5 text-left text-sm transition duration-150 ease-out',
            isActive
              ? isVoice
                ? 'bg-success-soft font-semibold text-success'
                : 'bg-accent-soft font-semibold text-accent'
              : 'text-text-muted hover:bg-surface-hover hover:text-text',
          )}
        >
          {isVoice ? (
            <Volume2 className="h-4 w-4 shrink-0 opacity-85" />
          ) : (
            <Hash className="h-4 w-4 shrink-0 opacity-85" />
          )}
          <span className="truncate">{room.name}</span>
          {isVoice && voiceParticipants.length > 0 && (
            <Badge variant="success" className="ml-auto px-1.5 py-0 text-[10px]">
              {voiceParticipants.length}
            </Badge>
          )}
        </button>

        {isVoice && voiceParticipants.length > 0 && (
          <ul className="ml-7 space-y-1 py-0.5">
            {voiceParticipants.map((p) => (
              <li key={p.userId} className="flex items-center gap-2 text-xs text-text-muted">
                <Avatar name={p.username} size="sm" speaking={p.speaking} className="h-5 w-5 text-[9px]" />
                <span className={cn('truncate', p.speaking && 'font-semibold text-text')}>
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
    <aside className="flex h-full w-[252px] shrink-0 flex-col border-r border-border bg-surface-1">
      {/* Sidebar header */}
      {mode === 'space' && space ? (
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/80 px-3">
          <div className="min-w-0">
            <h2 className="truncate font-display text-[15px] font-bold text-text">{space.name}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {canManageInvites && (
              <IconButton size="sm" label="Invite people" onClick={onOpenInvites}>
                <UserPlus className="h-4 w-4 text-accent-2" />
              </IconButton>
            )}
            <IconButton
              size="sm"
              label={`${TERMS.server} settings`}
              onClick={() => onOpenSpaceSettings(canManageRooms ? 'rooms' : 'overview')}
            >
              <Settings className="h-4 w-4" />
            </IconButton>
          </div>
        </header>
      ) : (
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/80 px-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-accent-2" />
            <h2 className="font-display text-[15px] font-bold text-text">Friends &amp; DMs</h2>
          </div>
          {pendingCount > 0 && <Badge variant="accent">{pendingCount}</Badge>}
        </header>
      )}

      <ScrollArea className="flex-1 px-2.5 py-3">
        {mode === 'space' && space ? (
          <div className="space-y-4">
            {/* Chat Rooms */}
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
                  <Popover open={createOpen && newRoomType === 'TEXT'} onOpenChange={(o) => {
                    if (o) setNewRoomType('TEXT');
                    setCreateOpen(o);
                  }}>
                    <PopoverTrigger asChild>
                      <IconButton size="sm" label={`New ${TERMS.textChannel.toLowerCase()}`}>
                        <Plus className="h-3.5 w-3.5" />
                      </IconButton>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-64 p-3">
                      <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-2.5">
                        <p className="font-display text-sm font-semibold text-text">
                          New {TERMS.textChannel}
                        </p>
                        <Input
                          value={newRoomName}
                          onChange={(e) => setNewRoomName(e.target.value)}
                          placeholder="project-updates"
                          autoFocus
                          className="h-8 text-xs"
                        />
                        {createError && <p className="text-xs text-danger">{createError}</p>}
                        <div className="flex justify-end gap-1.5">
                          <Button type="button" size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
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

            {/* Voice Rooms */}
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
                  <Popover open={createOpen && newRoomType === 'VOICE'} onOpenChange={(o) => {
                    if (o) setNewRoomType('VOICE');
                    setCreateOpen(o);
                  }}>
                    <PopoverTrigger asChild>
                      <IconButton size="sm" label={`New ${TERMS.voiceChannel.toLowerCase()}`}>
                        <Plus className="h-3.5 w-3.5" />
                      </IconButton>
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-64 p-3">
                      <form onSubmit={(e) => void handleCreateSubmit(e)} className="space-y-2.5">
                        <p className="font-display text-sm font-semibold text-text">
                          New {TERMS.voiceChannel}
                        </p>
                        <Input
                          value={newRoomName}
                          onChange={(e) => setNewRoomName(e.target.value)}
                          placeholder="studio-lounge"
                          autoFocus
                          className="h-8 text-xs"
                        />
                        {createError && <p className="text-xs text-danger">{createError}</p>}
                        <div className="flex justify-end gap-1.5">
                          <Button type="button" size="sm" variant="ghost" onClick={() => setCreateOpen(false)}>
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
          <div className="space-y-5">
            {/* Big Teal Add Friend button right on the Home/DMs sidebar too */}
            <button
              type="button"
              onClick={onOpenAddFriend}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent-2 px-3 py-2 text-xs font-bold text-[#07211d] shadow-soft transition hover:brightness-110 [[data-theme=paper]_&]:text-white"
            >
              <UserPlus className="h-4 w-4" />
              Add Friend
            </button>

            {/* Direct Messages list */}
            <section>
              <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Direct Messages ({dms.length})
              </p>
              {dms.length === 0 ? (
                <p className="px-2 text-xs text-text-muted">No DMs yet.</p>
              ) : (
                <ul className="space-y-0.5">
                  {dms.map((dm) => {
                    const active = dm.id === activeRoomId;
                    return (
                      <li key={dm.id}>
                        <button
                          type="button"
                          onClick={() => onSelectDm(dm)}
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-sm transition',
                            active
                              ? 'bg-accent-soft font-semibold text-accent'
                              : 'text-text-muted hover:bg-surface-hover hover:text-text',
                          )}
                        >
                          <Avatar name={dm.name} size="sm" />
                          <span className="truncate">{dm.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Friends list */}
            <section>
              <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Friends ({friends.length})
              </p>
              {friends.length === 0 ? (
                <p className="px-2 text-xs text-text-muted">Add someone by username above.</p>
              ) : (
                <ul className="space-y-0.5">
                  {friends.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => void handleStartDm(item.user.id)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] px-2 py-1.5 text-left text-sm text-text-muted transition hover:bg-surface-hover hover:text-text"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={item.user.username} size="sm" />
                          <span className="truncate">{item.user.username}</span>
                        </div>
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-60" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </ScrollArea>

      {/* Bottom signed-in user bar */}
      <footer className="flex h-13 shrink-0 items-center justify-between gap-2 border-t border-border/80 bg-bg/50 px-2.5">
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
              {myStatus?.statusText || 'Set status'}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton size="sm" label="Account settings" onClick={onOpenUserSettings}>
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
