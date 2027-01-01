// client/src/pages/WorkspacePage.tsx
// EchoSphere "Top-Shelf Studio" authenticated shell.
// ZERO vertical left icon rail or channel sidebar: floating StudioHeader + horizontal RoomPillStrip
// + sculpted elevated card stage (Home Bento Dashboard, Room card, or 2-card Split View).

import { Compass, Hash, Pin, Plus, Settings, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  APP_NAME,
  hasPermission,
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
import ContextSidebar from '../components/shell/ContextSidebar';
import MobileTabBar from '../components/shell/MobileTabBar';
import SpaceTabsHeader from '../components/shell/SpaceTabsHeader';
import AddFriendDialog from '../components/workspace/AddFriendDialog';
import CreateServerModal from '../components/workspace/CreateServerModal';
import DmSettingsModal from '../components/workspace/DmSettingsModal';
import HomeCanvas from '../components/workspace/HomeCanvas';
import InviteModal from '../components/workspace/InviteModal';
import MemberList from '../components/workspace/MemberList';
import MessagePane from '../components/workspace/MessagePane';
import NotificationsModal from '../components/workspace/NotificationsModal';
import PinsThreadsModal from '../components/workspace/PinsThreadsModal';
import SearchModal from '../components/workspace/SearchModal';
import SettingsModal from '../components/settings/SettingsModal';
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
  const isSettingsRoute = location.pathname.includes('/s/') && location.pathname.includes('/settings');
  const isUserSettingsRoute = location.pathname.startsWith('/settings');

  const [spaces, setSpaces] = useState<ServerSummary[]>([]);
  const [rooms, setRooms] = useState<ChannelPublic[]>([]);
  const [members, setMembers] = useState<ServerMemberPublic[]>([]);
  const [dms, setDms] = useState<DmChannelPublic[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [isLoadingSpaces, setIsLoadingSpaces] = useState(true);

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isPeopleOpen, setIsPeopleOpen] = useState(false);
  const [splitRoomId, setSplitRoomId] = useState<string | null>(null);
  const [mobileSpacesOpen, setMobileSpacesOpen] = useState(false);
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [homeRefreshSignal, setHomeRefreshSignal] = useState(0);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showCreateSpace, setShowCreateSpace] = useState(false);
  const [showInvites, setShowInvites] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [showPinsThreads, setShowPinsThreads] = useState(false);
  const [showDmSettings, setShowDmSettings] = useState(false);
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

    const onChannelCreated = (payload: Extract<DomainEvent, { type: 'channel.created' }>['payload']) => {
      if (payload.channel.serverId !== routeSpaceId) return;
      setRooms((prev) =>
        prev.some((r) => r.id === payload.channel.id)
          ? prev
          : [...prev, payload.channel].sort((a, b) => a.position - b.position),
      );
    };

    const onChannelUpdated = (payload: Extract<DomainEvent, { type: 'channel.updated' }>['payload']) => {
      if (payload.channel.serverId !== routeSpaceId) return;
      setRooms((prev) =>
        prev
          .map((r) => (r.id === payload.channel.id ? payload.channel : r))
          .sort((a, b) => a.position - b.position),
      );
    };

    const onChannelDeleted = (payload: Extract<DomainEvent, { type: 'channel.deleted' }>['payload']) => {
      if (payload.serverId !== routeSpaceId) return;
      setRooms((prev) => prev.filter((r) => r.id !== payload.channelId));
      setSplitRoomId((curr) => (curr === payload.channelId ? null : curr));
    };

    const onMemberJoined = (payload: Extract<DomainEvent, { type: 'member.joined' }>['payload']) => {
      if (payload.serverId !== routeSpaceId) return;
      setMembers((prev) =>
        prev.some((m) => m.userId === payload.member.userId)
          ? prev
          : [...prev, payload.member],
      );
    };

    const onMemberLeft = (payload: Extract<DomainEvent, { type: 'member.left' }>['payload']) => {
      if (payload.serverId !== routeSpaceId) return;
      setMembers((prev) => prev.filter((m) => m.userId !== payload.userId));
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(payload.userId);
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
      p: Extract<DomainEvent, { type: 'notification.created' }>['payload'],
    ) => {
      const incoming: NotificationPublic = {
        id: p.notificationId,
        userId: p.userId,
        serverId: p.serverId,
        channelId: p.channelId,
        messageId: p.messageId,
        type: p.notificationType,
        excerpt: p.excerpt,
        readAt: null,
        createdAt: new Date().toISOString(),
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
    setRooms((prev) => (prev.some((r) => r.id === created.id) ? prev : [...prev, created]));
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
    <div className="es-studio-backdrop flex h-screen w-screen flex-col overflow-hidden text-text">
      {/* Top Chrome-Style Space Tabs Bar (every Space gets first-class tab significance!) */}
      <SpaceTabsHeader
        spaces={spaces}
        activeSpace={activeSpace}
        isHomeRoute={isHomeRoute}
        isSidebarOpen={isSidebarOpen}
        user={user}
        myStatus={myStatus}
        unreadNotifications={unreadNotifications}
        isPeopleOpen={isPeopleOpen}
        isSplitActive={Boolean(splitRoom)}
        onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
        onGoHome={() => navigate('/home')}
        onSelectSpace={(id) => navigate(`/s/${id}`)}
        onOpenCreateSpace={() => setShowCreateSpace(true)}
        onOpenJoinInvite={() => navigate('/invite')}
        onOpenAddFriend={() => setShowAddFriend(true)}
        onOpenSearch={() => setShowSearch(true)}
        onOpenNotifications={() => setShowNotifications(true)}
        onTogglePeople={() => setIsPeopleOpen((v) => !v)}
        onToggleSplit={handleToggleSplit}
        onOpenStatus={() => setShowStatus(true)}
        onOpenUserSettings={() => navigate('/settings/profile')}
        onOpenSpaceSettings={() => {
          if (activeSpace) navigate(`/s/${activeSpace.id}/settings/rooms`);
        }}
        onLogout={handleLogout}
      />

      {/* Body: Contextual Left Sidebar (Rooms/Voices in Spaces; Friends/DMs in Home) + Main Stage */}
      <div className="flex min-h-0 flex-1 overflow-hidden border-t border-border bg-bg">
        {isSidebarOpen && (
          <div className="hidden h-full shrink-0 md:flex">
            <ContextSidebar
              mode={isHomeRoute ? 'home' : 'space'}
              space={isHomeRoute ? null : activeSpace}
              rooms={rooms}
              dms={dms}
              activeRoomId={isDmRoute ? (activeDm?.id ?? null) : (activeRoom?.id ?? null)}
              participantsByChannel={participantsByChannel}
              friendsRefreshSignal={homeRefreshSignal}
              user={user}
              myStatus={myStatus}
              onSelectRoom={(roomId) => {
                if (activeSpace) navigate(`/s/${activeSpace.id}/r/${roomId}`);
              }}
              onSelectDm={handleOpenDm}
              onCreateRoom={handleCreateRoom}
              onOpenAddFriend={() => setShowAddFriend(true)}
              onOpenInvites={() => setShowInvites(true)}
              onOpenSpaceSettings={(tab = 'rooms') => {
                if (activeSpace) navigate(`/s/${activeSpace.id}/settings/${tab}`);
              }}
              onOpenUserSettings={() => navigate('/settings/profile')}
              onOpenStatus={() => setShowStatus(true)}
              onLogout={handleLogout}
            />
          </div>
        )}

        {/* Main Canvas Stage */}
        <main className="relative flex min-w-0 flex-1 gap-3 overflow-hidden p-2 md:p-3">
        {isHomeRoute && !isDmRoute ? (
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-border/60 bg-bg/55 shadow-card backdrop-blur-sm">
            <HomeCanvas
              refreshSignal={homeRefreshSignal}
              onOpenDm={handleOpenDm}
              onCreateSpace={() => setShowCreateSpace(true)}
              onJoinInvite={() => navigate('/invite')}
            />
          </div>
        ) : isDmRoute && dmAsChannel && user ? (
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-border/80 bg-surface-1/90 shadow-card">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-2 w-2 rounded-full bg-accent-2" />
                <h1 className="truncate font-display text-sm font-semibold text-text">
                  {dmAsChannel.name}
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-text-muted">
                  {isConnected ? 'Live' : 'Reconnecting…'}
                </span>
                <IconButton
                  size="sm"
                  label="Conversation settings"
                  onClick={() => setShowDmSettings(true)}
                >
                  <Settings className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
            <MessagePane channel={dmAsChannel} myRole="MEMBER" currentUserId={user.id} />
          </div>
        ) : activeSpace && activeRoom && user ? (
          <div className="flex min-w-0 flex-1 gap-3 overflow-hidden">
            {/* Primary Floating Room Card */}
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-border/80 bg-surface-1/90 shadow-card">
              <div className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-bg text-accent">
                    {activeRoom.type === 'VOICE' ? (
                      <Volume2 className="h-4 w-4 text-success" />
                    ) : (
                      <Hash className="h-4 w-4" />
                    )}
                  </div>
                  <h1 className="truncate font-display text-[15px] font-semibold text-text">
                    {activeRoom.name}
                  </h1>
                </div>
                <div className="flex items-center gap-2">
                  {activeRoom.type !== 'VOICE' && (
                    <IconButton
                      size="sm"
                      label="Pins & Threads"
                      onClick={() => setShowPinsThreads(true)}
                    >
                      <Pin className="h-4 w-4" />
                    </IconButton>
                  )}
                  <span
                    className={
                      isConnected
                        ? 'rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success'
                        : 'rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent'
                    }
                  >
                    {isConnected ? 'Live' : 'Reconnecting…'}
                  </span>
                </div>
              </div>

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

            {/* Optional Second Floating Card for Desktop Split View */}
            {splitRoom && (
              <div className="hidden md:flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-border/80 bg-surface-1/90 shadow-card">
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-border/70 px-4">
                  <span className="truncate font-display text-sm font-semibold text-text">
                    {splitRoom.name}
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
          <div className="flex flex-1 items-center justify-center rounded-[22px] border border-border/70 bg-surface-1/80 p-6 shadow-card">
            {isLoadingSpaces ? (
              <p className="text-sm text-text-muted">Loading {APP_NAME}…</p>
            ) : spaces.length === 0 ? (
              <EmptyState
                icon={<Compass className="h-6 w-6 text-accent" />}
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
                description="Pick a room pill above or press Ctrl+K to jump anywhere."
              />
            )}
          </div>
        )}
        </main>
      </div>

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

      {/* Persistent floating CallBar (hides when already viewing the active voice room so controls never overlap) */}
      <CallBar
        activeViewRoomId={activeRoom?.id ?? null}
        onFocusCallRoom={(channelId, serverId) => navigate(`/s/${serverId}/r/${channelId}`)}
      />

      {/* Slide-over Context Drawer for People */}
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

      {/* Mobile Spaces & Rooms picker sheet (safe — zero delete buttons!) */}
      <Sheet open={mobileSpacesOpen} onOpenChange={setMobileSpacesOpen}>
        <SheetContent side="left" className="p-4 max-w-[300px]">
          <SheetTitle className="font-display text-lg font-bold text-text">
            {TERMS.servers} &amp; {TERMS.channels}
          </SheetTitle>
          <div className="mt-4 space-y-4 overflow-y-auto">
            <div className="flex flex-wrap gap-2">
              {spaces.map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  variant={s.id === activeSpace?.id ? 'primary' : 'secondary'}
                  onClick={() => navigate(`/s/${s.id}`)}
                >
                  {s.name}
                </Button>
              ))}
              <Button
                size="sm"
                variant="teal"
                onClick={() => {
                  setMobileSpacesOpen(false);
                  setShowCreateSpace(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New
              </Button>
            </div>
            {activeSpace && (
              <div className="space-y-1.5">
                {rooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      navigate(`/s/${activeSpace.id}/r/${room.id}`);
                      setMobileSpacesOpen(false);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-[12px] border border-border bg-bg px-3 py-2.5 text-left text-sm font-medium text-text hover:bg-surface-2"
                  >
                    {room.type === 'VOICE' ? (
                      <Volume2 className="h-4 w-4 text-success" />
                    ) : (
                      <Hash className="h-4 w-4 text-accent" />
                    )}
                    <span className="truncate">{room.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Quick Add Friend Dialog (from the solid Teal header button) */}
      <AddFriendDialog
        open={showAddFriend}
        onOpenChange={setShowAddFriend}
        onSent={() => setHomeRefreshSignal((n) => n + 1)}
      />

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
          rooms={rooms}
          initialTab={routeSettingsTab ?? 'overview'}
          onClose={() =>
            navigate(
              activeRoom ? `/s/${activeSpace.id}/r/${activeRoom.id}` : `/s/${activeSpace.id}`,
            )
          }
          onRenameRoom={handleRenameRoom}
          onDeleteRoom={handleDeleteRoom}
          onLeaveSpace={handleLeaveSpace}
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

      {isUserSettingsRoute && (
        <SettingsModal
          initialTab={routeSettingsTab ?? 'profile'}
          onClose={() => navigate(-1)}
        />
      )}

      {showDmSettings && activeDm && user && (
        <DmSettingsModal
          dm={activeDm}
          currentUserId={user.id}
          onClose={() => setShowDmSettings(false)}
          onUpdated={() => {
            void listDmsApi().then(setDms).catch(() => undefined);
          }}
          onHiddenOrLeft={() => {
            void listDmsApi().then(setDms).catch(() => undefined);
            navigate('/home', { replace: true });
          }}
        />
      )}

      {showPinsThreads && activeRoom && activeSpace && (
        <PinsThreadsModal
          channelId={activeRoom.id}
          channelName={activeRoom.name}
          canManagePins={hasPermission(activeSpace.role, 'message:delete_any')}
          onClose={() => setShowPinsThreads(false)}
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
