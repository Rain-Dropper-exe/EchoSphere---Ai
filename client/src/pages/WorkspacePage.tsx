// client/src/pages/WorkspacePage.tsx
// EchoSphere "Dock & Canvas" authenticated shell.
// Coordinates Dock, collapsible RoomTree, TopBar, split view (desktop, max 2 rooms),
// slide-over People Sheet, floating CallBar (persistent voice across navigation),
// Ctrl/Cmd+K AppCommandPalette, Home (Friends/DMs), Space settings, and mobile bottom tabs.

import { Compass, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  APP_NAME,
  SOCKET_EVENTS,
  TERMS,
  type ChannelPublic,
  type ChannelType,
  type DmChannelPublic,
  type DomainEvent,
  type NotificationPublic,
  type PresenceListResponse,
  type PresenceUpdatePayload,
  type ServerMemberPublic,
  type ServerSummary,
  type UserStatusResponse,
} from '@echosphere/shared';
import AppCommandPalette from '../components/shell/AppCommandPalette';
import CallBar from '../components/shell/CallBar';
import Dock from '../components/shell/Dock';
import MobileTabBar from '../components/shell/MobileTabBar';
import RoomTree from '../components/shell/RoomTree';
import TopBar from '../components/shell/TopBar';
import CreateServerModal from '../components/workspace/CreateServerModal';
import HomeCanvas from '../components/workspace/HomeCanvas';
import InviteModal from '../components/workspace/InviteModal';
import MemberList from '../components/workspace/MemberList';
import MessagePane from '../components/workspace/MessagePane';
import NotificationsModal from '../components/workspace/NotificationsModal';
import SearchModal from '../components/workspace/SearchModal';
import SpaceSettingsModal from '../components/workspace/SpaceSettingsModal';
import StatusModal from '../components/workspace/StatusModal';
import VoiceChannelPane from '../components/workspace/VoiceChannelPane';
import { getMeApi, logoutApi } from '../lib/api';
import {
  listNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../lib/v5Api';
import { listDmsApi } from '../lib/v6Api';
import {
  changeMemberRoleApi,
  createChannelApi,
  createServerApi,
  deleteChannelApi,
  deleteServerApi,
  kickMemberApi,
  leaveServerApi,
  listChannelsApi,
  listMembersApi,
  listServersApi,
  renameChannelApi,
} from '../lib/workspaceApi';
import { useSocket } from '../providers/socketContext';
import { useAuthStore } from '../stores/authStore';
import { useVoiceStore } from '../stores/voiceStore';
import { Button, EmptyState, IconButton, Sheet, SheetContent, SheetTitle, toast } from '../ui';

export default function WorkspacePage() {
  const { spaceId: routeSpaceId, roomId: routeRoomId, tab: routeSettingsTab } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const { socket, isConnected } = useSocket();

  const bindVoiceSocket = useVoiceStore((s) => s.bindSocket);
  const leaveVoice = useVoiceStore((s) => s.leave);
  const participantsByChannel = useVoiceStore((s) => s.participantsByChannel);

  const isHomeRoute = location.pathname.startsWith('/home');
  const isDmRoute = location.pathname.startsWith('/home/dm/');
  const isSettingsRoute = location.pathname.includes('/settings');

  const [spaces, setSpaces] = useState<ServerSummary[]>([]);
  const [rooms, setRooms] = useState<ChannelPublic[]>([]);
  const [members, setMembers] = useState<ServerMemberPublic[]>([]);
  const [dms, setDms] = useState<DmChannelPublic[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [isLoadingSpaces, setIsLoadingSpaces] = useState(true);

  const [isTreeOpen, setIsTreeOpen] = useState(true);
  const [isPeopleOpen, setIsPeopleOpen] = useState(false);
  const [splitRoomId, setSplitRoomId] = useState<string | null>(null);
  const [mobileSpacesOpen, setMobileSpacesOpen] = useState(false);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showCreateSpace, setShowCreateSpace] = useState(false);
  const [showInvites, setShowInvites] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [myStatus, setMyStatus] = useState<UserStatusResponse | null>(null);

  const [notifications, setNotifications] = useState<NotificationPublic[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const activeSpace = spaces.find((s) => s.id === routeSpaceId) ?? null;
  const activeRoom = rooms.find((r) => r.id === routeRoomId) ?? null;
  const activeDm = isDmRoute ? (dms.find((d) => d.id === routeRoomId) ?? null) : null;
  const splitRoom = splitRoomId ? (rooms.find((r) => r.id === splitRoomId) ?? null) : null;

  // Bind Socket.IO instance to the persistent voice store.
  useEffect(() => {
    return bindVoiceSocket(socket, user?.id ?? null);
  }, [bindVoiceSocket, socket, user?.id]);

  // Global Ctrl/Cmd+K shortcut for Command Palette.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadSpaces = useCallback(async () => {
    setIsLoadingSpaces(true);
    try {
      const [spaceList, dmList] = await Promise.all([listServersApi(), listDmsApi()]);
      setSpaces(spaceList);
      setDms(dmList);
      const firstSpace = spaceList[0];
      if (!isHomeRoute && !routeSpaceId && firstSpace) {
        navigate(`/s/${firstSpace.id}`, { replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to load ${TERMS.servers.toLowerCase()}.`);
    } finally {
      setIsLoadingSpaces(false);
    }
  }, [isHomeRoute, navigate, routeSpaceId]);

  useEffect(() => {
    void loadSpaces();
  }, [loadSpaces]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getMeApi();
        if (active) setUser(result.user);
      } catch {
        // Handled globally by apiFetch refresh/redirect.
      }
    })();
    return () => {
      active = false;
    };
  }, [setUser]);

  const loadSpaceContext = useCallback(
    async (spaceId: string) => {
      try {
        const [roomList, memberList] = await Promise.all([
          listChannelsApi(spaceId),
          listMembersApi(spaceId),
        ]);
        setRooms(roomList);
        setMembers(memberList);

        const firstRoom = roomList[0];
        if (!routeRoomId && !isSettingsRoute && firstRoom) {
          navigate(`/s/${spaceId}/r/${firstRoom.id}`, { replace: true });
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to load space details.');
      }
    },
    [isSettingsRoute, navigate, routeRoomId],
  );

  useEffect(() => {
    if (!routeSpaceId) {
      setRooms([]);
      setMembers([]);
      setOnlineUserIds(new Set());
      setSplitRoomId(null);
      return;
    }
    void loadSpaceContext(routeSpaceId);
  }, [routeSpaceId, loadSpaceContext]);

  // Real-time presence + room/member updates for the active Space.
  useEffect(() => {
    if (!socket || !routeSpaceId) return;

    if (isConnected) {
      socket.emit(
        SOCKET_EVENTS.PRESENCE_LIST,
        { serverId: routeSpaceId },
        (response: PresenceListResponse) => {
          if (response?.serverId === routeSpaceId) {
            setOnlineUserIds(new Set(response.onlineUserIds));
          }
        },
      );
    }

    const onPresenceUpdate = (payload: PresenceUpdatePayload) => {
      if (payload.serverId !== routeSpaceId) return;
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (payload.status === 'online') next.add(payload.userId);
        else next.delete(payload.userId);
        return next;
      });
    };

    const onChannelCreated = (event: Extract<DomainEvent, { type: 'channel.created' }>) => {
      if (event.payload.channel.serverId !== routeSpaceId) return;
      setRooms((prev) =>
        prev.some((r) => r.id === event.payload.channel.id)
          ? prev
          : [...prev, event.payload.channel].sort((a, b) => a.position - b.position),
      );
    };

    const onChannelUpdated = (event: Extract<DomainEvent, { type: 'channel.updated' }>) => {
      if (event.payload.channel.serverId !== routeSpaceId) return;
      setRooms((prev) =>
        prev
          .map((r) => (r.id === event.payload.channel.id ? event.payload.channel : r))
          .sort((a, b) => a.position - b.position),
      );
    };

    const onChannelDeleted = (event: Extract<DomainEvent, { type: 'channel.deleted' }>) => {
      if (event.payload.serverId !== routeSpaceId) return;
      setRooms((prev) => prev.filter((r) => r.id !== event.payload.channelId));
      setSplitRoomId((curr) => (curr === event.payload.channelId ? null : curr));
    };

    const onMemberJoined = (event: Extract<DomainEvent, { type: 'member.joined' }>) => {
      if (event.payload.serverId !== routeSpaceId) return;
      setMembers((prev) =>
        prev.some((m) => m.userId === event.payload.member.userId)
          ? prev
          : [...prev, event.payload.member],
      );
    };

    const onMemberLeft = (event: Extract<DomainEvent, { type: 'member.left' }>) => {
      if (event.payload.serverId !== routeSpaceId) return;
      setMembers((prev) => prev.filter((m) => m.userId !== event.payload.userId));
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(event.payload.userId);
        return next;
      });
    };

    socket.on(SOCKET_EVENTS.PRESENCE_UPDATE, onPresenceUpdate);
    socket.on(SOCKET_EVENTS.CHANNEL_CREATED, onChannelCreated);
    socket.on(SOCKET_EVENTS.CHANNEL_UPDATED, onChannelUpdated);
    socket.on(SOCKET_EVENTS.CHANNEL_DELETED, onChannelDeleted);
    socket.on(SOCKET_EVENTS.MEMBER_JOINED, onMemberJoined);
    socket.on(SOCKET_EVENTS.MEMBER_LEFT, onMemberLeft);

    return () => {
      socket.off(SOCKET_EVENTS.PRESENCE_UPDATE, onPresenceUpdate);
      socket.off(SOCKET_EVENTS.CHANNEL_CREATED, onChannelCreated);
      socket.off(SOCKET_EVENTS.CHANNEL_UPDATED, onChannelUpdated);
      socket.off(SOCKET_EVENTS.CHANNEL_DELETED, onChannelDeleted);
      socket.off(SOCKET_EVENTS.MEMBER_JOINED, onMemberJoined);
      socket.off(SOCKET_EVENTS.MEMBER_LEFT, onMemberLeft);
    };
  }, [socket, isConnected, routeSpaceId]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await listNotificationsApi();
        if (active) {
          setNotifications(result.notifications);
          setUnreadNotifications(result.unreadCount);
          setNotificationsError(null);
        }
      } catch (err) {
        if (active) {
          setNotificationsError(
            err instanceof Error ? err.message : 'Failed to load notifications.',
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onNotificationCreated = (
      event: Extract<DomainEvent, { type: 'notification.created' }>,
    ) => {
      const p = event.payload;
      const incoming: NotificationPublic = {
        id: p.notificationId,
        userId: p.userId,
        serverId: p.serverId,
        channelId: p.channelId,
        messageId: p.messageId,
        type: p.notificationType,
        excerpt: p.excerpt,
        readAt: null,
        createdAt: event.occurredAt,
      };
      setNotifications((prev) =>
        prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev],
      );
      setUnreadNotifications((c) => c + 1);
    };

    socket.on(SOCKET_EVENTS.NOTIFICATION_CREATED, onNotificationCreated);
    return () => {
      socket.off(SOCKET_EVENTS.NOTIFICATION_CREATED, onNotificationCreated);
    };
  }, [socket]);

  const handleCreateSpace = async (name: string) => {
    const created = await createServerApi({ name });
    const summary: ServerSummary = {
      id: created.id,
      name: created.name,
      iconUrl: created.iconUrl,
      ownerId: created.ownerId,
      role: created.role,
      createdAt: created.createdAt,
    };
    setSpaces((prev) => [...prev, summary]);
    const firstRoomId = created.channels[0]?.id;
    navigate(firstRoomId ? `/s/${created.id}/r/${firstRoomId}` : `/s/${created.id}`);
  };

  const handleDeleteSpace = async () => {
    if (!activeSpace) return;
    await deleteServerApi(activeSpace.id);
    const remaining = spaces.filter((s) => s.id !== activeSpace.id);
    setSpaces(remaining);
    navigate(remaining[0] ? `/s/${remaining[0].id}` : '/home', { replace: true });
  };

  const handleLeaveSpace = async () => {
    if (!activeSpace) return;
    await leaveServerApi(activeSpace.id);
    const remaining = spaces.filter((s) => s.id !== activeSpace.id);
    setSpaces(remaining);
    navigate(remaining[0] ? `/s/${remaining[0].id}` : '/home', { replace: true });
  };

  const handleCreateRoom = async (name: string, type: ChannelType) => {
    if (!activeSpace) return;
    const created = await createChannelApi(activeSpace.id, { name, type });
    setRooms((prev) => [...prev, created]);
    navigate(`/s/${activeSpace.id}/r/${created.id}`);
  };

  const handleRenameRoom = async (roomId: string, name: string) => {
    const updated = await renameChannelApi(roomId, { name });
    setRooms((prev) => prev.map((r) => (r.id === roomId ? updated : r)));
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!activeSpace) return;
    await deleteChannelApi(roomId);
    const remaining = rooms.filter((r) => r.id !== roomId);
    setRooms(remaining);
    if (splitRoomId === roomId) setSplitRoomId(null);
    if (activeRoom?.id === roomId) {
      navigate(
        remaining[0] ? `/s/${activeSpace.id}/r/${remaining[0].id}` : `/s/${activeSpace.id}`,
        { replace: true },
      );
    }
  };

  const handleKickMember = async (userId: string) => {
    if (!activeSpace) return;
    await kickMemberApi(activeSpace.id, userId);
    setMembers((prev) => prev.filter((m) => m.userId !== userId));
  };

  const handleChangeMemberRole = async (userId: string, role: 'ADMIN' | 'MEMBER') => {
    if (!activeSpace) return;
    await changeMemberRoleApi(activeSpace.id, userId, role);
    setMembers((prev) => prev.map((m) => (m.userId === userId ? { ...m, role } : m)));
  };

  const handleToggleSplit = () => {
    if (splitRoomId) {
      setSplitRoomId(null);
      return;
    }
    const candidate = rooms.find((r) => r.id !== activeRoom?.id) ?? activeRoom;
    if (candidate) {
      setSplitRoomId(candidate.id);
    }
  };

  const handleOpenDm = (dm: DmChannelPublic) => {
    setDms((prev) => (prev.some((d) => d.id === dm.id) ? prev : [dm, ...prev]));
    navigate(`/home/dm/${dm.id}`);
  };

  const handleLogout = async () => {
    // Explicitly tear down any active voice call on logout.
    leaveVoice();
    await logoutApi();
    navigate('/login', { replace: true });
  };

  const dmAsChannel: ChannelPublic | null = activeDm
    ? {
        id: activeDm.id,
        serverId: '',
        name: activeDm.name,
        type: 'TEXT',
        position: 0,
        createdAt: activeDm.createdAt,
      }
    : null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-bg text-text md:flex-row">
      {/* Desktop Dock */}
      <Dock
        spaces={spaces}
        activeSpaceId={activeSpace?.id ?? null}
        isHomeActive={isHomeRoute}
        onSelectHome={() => navigate('/home')}
        onSelectSpace={(id) => navigate(`/s/${id}`)}
        onOpenCreateSpace={() => setShowCreateSpace(true)}
      />

      {/* Desktop collapsible Room Tree */}
      {isTreeOpen && (
        <div className="hidden md:flex h-full shrink-0">
          <RoomTree
            space={isHomeRoute ? null : activeSpace}
            rooms={rooms}
            activeRoomId={activeRoom?.id ?? null}
            participantsByChannel={participantsByChannel}
            user={user}
            myStatus={myStatus}
            onSelectRoom={(roomId) => {
              if (activeSpace) navigate(`/s/${activeSpace.id}/r/${roomId}`);
            }}
            onCreateRoom={handleCreateRoom}
            onRenameRoom={handleRenameRoom}
            onDeleteRoom={handleDeleteRoom}
            onOpenInvites={() => setShowInvites(true)}
            onOpenSpaceSettings={() => {
              if (activeSpace) navigate(`/s/${activeSpace.id}/settings/overview`);
            }}
            onOpenStatus={() => setShowStatus(true)}
            onDeleteSpace={handleDeleteSpace}
            onLeaveSpace={handleLeaveSpace}
            onLogout={handleLogout}
          />
        </div>
      )}

      {/* Main Canvas area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          room={isDmRoute ? dmAsChannel : activeRoom}
          titleOverride={isHomeRoute ? 'Home' : APP_NAME}
          isLive={isConnected}
          unreadNotifications={unreadNotifications}
          isTreeOpen={isTreeOpen}
          isSplitOpen={Boolean(splitRoom)}
          isPeopleOpen={isPeopleOpen}
          onToggleTree={() => setIsTreeOpen((v) => !v)}
          onOpenSearch={() => setShowSearch(true)}
          onOpenNotifications={() => setShowNotifications(true)}
          onTogglePeople={() => setIsPeopleOpen((v) => !v)}
          onToggleSplit={handleToggleSplit}
          onOpenCommandPalette={() => setPaletteOpen(true)}
        />

        <main className="relative flex min-h-0 flex-1 overflow-hidden">
          {isHomeRoute && !isDmRoute ? (
            <HomeCanvas onOpenDm={handleOpenDm} />
          ) : isDmRoute && dmAsChannel && user ? (
            <MessagePane channel={dmAsChannel} myRole="MEMBER" currentUserId={user.id} />
          ) : activeSpace && activeRoom && user ? (
            <div className="flex min-w-0 flex-1 overflow-hidden">
              <div className="flex min-w-0 flex-1 flex-col">
                {activeRoom.type === 'VOICE' ? (
                  <VoiceChannelPane channel={activeRoom} currentUserId={user.id} />
                ) : (
                  <MessagePane
                    channel={activeRoom}
                    myRole={activeSpace.role}
                    currentUserId={user.id}
                  />
                )}
              </div>

              {/* Signature Split View: second room side by side (desktop only) */}
              {splitRoom && (
                <div className="hidden md:flex min-w-0 flex-1 flex-col border-l border-border">
                  <div className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-surface-1 px-3">
                    <span className="truncate font-display text-xs font-semibold text-text">
                      Split: {splitRoom.name}
                    </span>
                    <IconButton
                      size="sm"
                      label="Close split pane"
                      onClick={() => setSplitRoomId(null)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                  {splitRoom.type === 'VOICE' ? (
                    <VoiceChannelPane channel={splitRoom} currentUserId={user.id} />
                  ) : (
                    <MessagePane
                      channel={splitRoom}
                      myRole={activeSpace.role}
                      currentUserId={user.id}
                    />
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              {isLoadingSpaces ? (
                <p className="text-sm text-text-muted">Loading {APP_NAME}…</p>
              ) : spaces.length === 0 ? (
                <EmptyState
                  icon={<Compass className="h-6 w-6" />}
                  title={`Welcome to ${APP_NAME}`}
                  description={`Create your first ${TERMS.server.toLowerCase()} or join one with an invite code.`}
                  action={
                    <div className="flex flex-wrap justify-center gap-2.5">
                      <Button onClick={() => setShowCreateSpace(true)}>
                        <Plus className="h-4 w-4" /> Create {TERMS.server}
                      </Button>
                      <Button variant="secondary" asChild>
                        <Link to="/invite">Join by Invite</Link>
                      </Button>
                    </div>
                  }
                />
              ) : (
                <EmptyState
                  title={`Select a ${TERMS.channel.toLowerCase()}`}
                  description={`Pick a room from the sidebar or press Ctrl+K to jump anywhere.`}
                />
              )}
            </div>
          )}
        </main>

        {/* Mobile bottom tab bar (<768px) */}
        <MobileTabBar
          activeTab={isHomeRoute ? 'home' : mobileSpacesOpen ? 'spaces' : 'spaces'}
          onSelectHome={() => {
            setMobileSpacesOpen(false);
            navigate('/home');
          }}
          onSelectSpaces={() => setMobileSpacesOpen(true)}
          onSelectSearch={() => setShowSearch(true)}
          onSelectYou={() => setShowStatus(true)}
        />
      </div>

      {/* Persistent floating CallBar (stays visible while browsing any room/Space) */}
      <CallBar
        onFocusCallRoom={(channelId, serverId) => navigate(`/s/${serverId}/r/${channelId}`)}
      />

      {/* Slide-over Context Drawer for People (right sheet desktop / bottom sheet mobile) */}
      <Sheet open={isPeopleOpen} onOpenChange={setIsPeopleOpen}>
        <SheetContent side="right" className="p-0">
          <div className="border-b border-border px-5 py-4">
            <SheetTitle>{TERMS.members}</SheetTitle>
          </div>
          {activeSpace && user && (
            <MemberList
              members={members}
              onlineUserIds={onlineUserIds}
              myRole={activeSpace.role}
              currentUserId={user.id}
              onKickMember={handleKickMember}
              onChangeMemberRole={handleChangeMemberRole}
            />
          )}
        </SheetContent>
      </Sheet>

      {/* Mobile Spaces & Rooms drawer */}
      <Sheet open={mobileSpacesOpen} onOpenChange={setMobileSpacesOpen}>
        <SheetContent side="left" className="p-0 max-w-[320px]">
          <SheetTitle className="sr-only">{TERMS.servers}</SheetTitle>
          <div className="flex h-full">
            <div className="flex w-14 flex-col items-center gap-2 border-r border-border bg-bg py-3">
              {spaces.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => navigate(`/s/${s.id}`)}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[12px] bg-surface-1 font-display text-xs font-semibold text-text hover:bg-accent hover:text-accent-ink"
                >
                  {s.name.slice(0, 2).toUpperCase()}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileSpacesOpen(false);
                  setShowCreateSpace(true);
                }}
                aria-label="Create space"
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[12px] bg-surface-1 text-accent-2"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <RoomTree
                space={activeSpace}
                rooms={rooms}
                activeRoomId={activeRoom?.id ?? null}
                participantsByChannel={participantsByChannel}
                user={user}
                myStatus={myStatus}
                onSelectRoom={(roomId) => {
                  if (activeSpace) {
                    navigate(`/s/${activeSpace.id}/r/${roomId}`);
                    setMobileSpacesOpen(false);
                  }
                }}
                onCreateRoom={handleCreateRoom}
                onRenameRoom={handleRenameRoom}
                onDeleteRoom={handleDeleteRoom}
                onOpenInvites={() => {
                  setMobileSpacesOpen(false);
                  setShowInvites(true);
                }}
                onOpenSpaceSettings={() => {
                  setMobileSpacesOpen(false);
                  if (activeSpace) navigate(`/s/${activeSpace.id}/settings/overview`);
                }}
                onOpenStatus={() => {
                  setMobileSpacesOpen(false);
                  setShowStatus(true);
                }}
                onDeleteSpace={handleDeleteSpace}
                onLeaveSpace={handleLeaveSpace}
                onLogout={handleLogout}
              />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Global Ctrl/Cmd+K Command Palette */}
      <AppCommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        spaces={spaces}
        rooms={rooms}
        people={members}
        onGoHome={() => navigate('/home')}
        onSelectSpace={(id) => navigate(`/s/${id}`)}
        onSelectRoom={(roomId) => {
          if (activeSpace) navigate(`/s/${activeSpace.id}/r/${roomId}`);
        }}
        onOpenCreateSpace={() => setShowCreateSpace(true)}
        onOpenSearch={() => setShowSearch(true)}
        onOpenPeople={() => setIsPeopleOpen(true)}
      />

      {showCreateSpace && (
        <CreateServerModal
          onClose={() => setShowCreateSpace(false)}
          onCreate={handleCreateSpace}
        />
      )}

      {showInvites && activeSpace && (
        <InviteModal
          serverId={activeSpace.id}
          serverName={activeSpace.name}
          onClose={() => setShowInvites(false)}
        />
      )}

      {isSettingsRoute && activeSpace && (
        <SpaceSettingsModal
          space={activeSpace}
          initialTab={routeSettingsTab ?? 'overview'}
          onClose={() =>
            navigate(
              activeRoom ? `/s/${activeSpace.id}/r/${activeRoom.id}` : `/s/${activeSpace.id}`,
            )
          }
          onDeleteSpace={handleDeleteSpace}
        />
      )}

      {showNotifications && (
        <NotificationsModal
          notifications={notifications}
          unreadCount={unreadNotifications}
          error={notificationsError}
          onClose={() => setShowNotifications(false)}
          onMarkRead={async (id) => {
            await markNotificationReadApi(id);
            setNotifications((prev) =>
              prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)),
            );
            setUnreadNotifications((c) => Math.max(0, c - 1));
          }}
          onMarkAllRead={async () => {
            await markAllNotificationsReadApi();
            const now = new Date().toISOString();
            setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
            setUnreadNotifications(0);
          }}
          onJumpToChannel={(spaceId, roomId) => navigate(`/s/${spaceId}/r/${roomId}`)}
        />
      )}

      {showSearch && (
        <SearchModal
          activeServerId={activeSpace?.id}
          onClose={() => setShowSearch(false)}
          onSelectResult={(result) => {
            if (result.serverId) {
              navigate(`/s/${result.serverId}/r/${result.channelId}`);
            } else {
              navigate(`/home/dm/${result.channelId}`);
            }
          }}
        />
      )}

      {showStatus && (
        <StatusModal
          initialStatus={myStatus}
          onClose={() => setShowStatus(false)}
          onSaved={(updated) => setMyStatus(updated)}
        />
      )}
    </div>
  );
}
