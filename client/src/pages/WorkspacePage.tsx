// client/src/pages/WorkspacePage.tsx
// Main authenticated V3 shell combining ServerRail, ChannelSidebar, MessagePane, and MemberList.
// Synchronizes selected server and channel with URL params (/channels/:serverId/:channelId).

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  SOCKET_EVENTS,
  VOICE_EVENTS,
  type ChannelPublic,
  type ChannelType,
  type DomainEvent,
  type NotificationPublic,
  type PresenceListResponse,
  type PresenceUpdatePayload,
  type ServerMemberPublic,
  type ServerSummary,
  type UserStatusResponse,
  type VoiceParticipantState,
} from '@discord/shared';
import {
  listNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../lib/v5Api';
import FriendsModal from '../components/workspace/FriendsModal';
import NotificationsModal from '../components/workspace/NotificationsModal';
import SearchModal from '../components/workspace/SearchModal';
import StatusModal from '../components/workspace/StatusModal';
import VoiceChannelPane from '../components/workspace/VoiceChannelPane';
import WebhooksModal from '../components/workspace/WebhooksModal';
import { useSocket } from '../providers/SocketProvider';
import ChannelSidebar from '../components/workspace/ChannelSidebar';
import CreateServerModal from '../components/workspace/CreateServerModal';
import InviteModal from '../components/workspace/InviteModal';
import MemberList from '../components/workspace/MemberList';
import MessagePane from '../components/workspace/MessagePane';
import ServerRail from '../components/workspace/ServerRail';
import { getMeApi, logoutApi } from '../lib/api';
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
import { useAuthStore } from '../stores/authStore';

export default function WorkspacePage() {
  const { serverId: routeServerId, channelId: routeChannelId } = useParams();
  const navigate = useNavigate();

  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const { socket, isConnected } = useSocket();

  const [servers, setServers] = useState<ServerSummary[]>([]);
  const [channels, setChannels] = useState<ChannelPublic[]>([]);
  const [members, setMembers] = useState<ServerMemberPublic[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [isLoadingServers, setIsLoadingServers] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreateServer, setShowCreateServer] = useState(false);
  const [showInvites, setShowInvites] = useState(false);
  const [showWebhooks, setShowWebhooks] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showFriends, setShowFriends] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showStatus, setShowStatus] = useState(false);
  const [myStatus, setMyStatus] = useState<UserStatusResponse | null>(null);
  const [voiceParticipantCounts, setVoiceParticipantCounts] = useState<Map<string, number>>(
    new Map(),
  );
  const [notifications, setNotifications] = useState<NotificationPublic[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const activeServer = servers.find((s) => s.id === routeServerId) ?? null;
  const activeChannel = channels.find((c) => c.id === routeChannelId) ?? null;

  const loadServers = useCallback(async () => {
    setIsLoadingServers(true);
    try {
      const list = await listServersApi();
      setServers(list);
      setError(null);
      const firstServer = list[0];
      if (!routeServerId && firstServer) {
        navigate(`/channels/${firstServer.id}`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load servers.');
    } finally {
      setIsLoadingServers(false);
    }
  }, [navigate, routeServerId]);

  useEffect(() => {
    void loadServers();
  }, [loadServers]);

  // Keep user profile fresh from /api/v1/users/me on mount.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await getMeApi();
        if (active) {
          setUser(result.user);
        }
      } catch {
        // Session error is handled globally via apiFetch.
      }
    })();
    return () => {
      active = false;
    };
  }, [setUser]);

  const loadServerContext = useCallback(
    async (serverId: string) => {
      try {
        const [channelList, memberList] = await Promise.all([
          listChannelsApi(serverId),
          listMembersApi(serverId),
        ]);
        setChannels(channelList);
        setMembers(memberList);
        setError(null);

        const firstChannel = channelList[0];
        if (!routeChannelId && firstChannel) {
          navigate(`/channels/${serverId}/${firstChannel.id}`, { replace: true });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load server details.');
      }
    },
    [navigate, routeChannelId],
  );

  useEffect(() => {
    if (!routeServerId) {
      setChannels([]);
      setMembers([]);
      setOnlineUserIds(new Set());
      return;
    }
    void loadServerContext(routeServerId);
  }, [routeServerId, loadServerContext]);

  // Real-time presence + channel/member updates for the active server.
  useEffect(() => {
    if (!socket || !routeServerId) {
      return;
    }

    if (isConnected) {
      socket.emit(
        SOCKET_EVENTS.PRESENCE_LIST,
        { serverId: routeServerId },
        (response: PresenceListResponse) => {
          if (response?.serverId === routeServerId) {
            setOnlineUserIds(new Set(response.onlineUserIds));
          }
        },
      );
    }

    const onPresenceUpdate = (payload: PresenceUpdatePayload) => {
      if (payload.serverId !== routeServerId) {
        return;
      }
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        if (payload.status === 'online') {
          next.add(payload.userId);
        } else {
          next.delete(payload.userId);
        }
        return next;
      });
    };

    const onChannelCreated = (event: Extract<DomainEvent, { type: 'channel.created' }>) => {
      if (event.payload.channel.serverId !== routeServerId) {
        return;
      }
      setChannels((prev) => {
        if (prev.some((c) => c.id === event.payload.channel.id)) {
          return prev;
        }
        return [...prev, event.payload.channel].sort((a, b) => a.position - b.position);
      });
    };

    const onChannelUpdated = (event: Extract<DomainEvent, { type: 'channel.updated' }>) => {
      if (event.payload.channel.serverId !== routeServerId) {
        return;
      }
      setChannels((prev) =>
        prev
          .map((c) => (c.id === event.payload.channel.id ? event.payload.channel : c))
          .sort((a, b) => a.position - b.position),
      );
    };

    const onChannelDeleted = (event: Extract<DomainEvent, { type: 'channel.deleted' }>) => {
      if (event.payload.serverId !== routeServerId) {
        return;
      }
      setChannels((prev) => prev.filter((c) => c.id !== event.payload.channelId));
    };

    const onMemberJoined = (event: Extract<DomainEvent, { type: 'member.joined' }>) => {
      if (event.payload.serverId !== routeServerId) {
        return;
      }
      setMembers((prev) => {
        if (prev.some((m) => m.userId === event.payload.member.userId)) {
          return prev;
        }
        return [...prev, event.payload.member];
      });
    };

    const onMemberLeft = (event: Extract<DomainEvent, { type: 'member.left' }>) => {
      if (event.payload.serverId !== routeServerId) {
        return;
      }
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
  }, [socket, isConnected, routeServerId]);

  const handleCreateServer = async (name: string) => {
    const created = await createServerApi({ name });
    const summary: ServerSummary = {
      id: created.id,
      name: created.name,
      iconUrl: created.iconUrl,
      ownerId: created.ownerId,
      role: created.role,
      createdAt: created.createdAt,
    };
    setServers((prev) => [...prev, summary]);
    const firstChannelId = created.channels[0]?.id;
    navigate(firstChannelId ? `/channels/${created.id}/${firstChannelId}` : `/channels/${created.id}`);
  };

  const handleDeleteServer = async () => {
    if (!activeServer) {
      return;
    }
    await deleteServerApi(activeServer.id);
    const remaining = servers.filter((s) => s.id !== activeServer.id);
    setServers(remaining);
    navigate(remaining[0] ? `/channels/${remaining[0].id}` : '/', { replace: true });
  };

  const handleLeaveServer = async () => {
    if (!activeServer) {
      return;
    }
    await leaveServerApi(activeServer.id);
    const remaining = servers.filter((s) => s.id !== activeServer.id);
    setServers(remaining);
    navigate(remaining[0] ? `/channels/${remaining[0].id}` : '/', { replace: true });
  };

  const handleCreateChannel = async (name: string, type: ChannelType) => {
    if (!activeServer) {
      return;
    }
    const created = await createChannelApi(activeServer.id, { name, type });
    setChannels((prev) => [...prev, created]);
    navigate(`/channels/${activeServer.id}/${created.id}`);
  };

  const handleRenameChannel = async (channelId: string, name: string) => {
    const updated = await renameChannelApi(channelId, { name });
    setChannels((prev) => prev.map((c) => (c.id === channelId ? updated : c)));
  };

  const handleDeleteChannel = async (channelId: string) => {
    if (!activeServer) {
      return;
    }
    await deleteChannelApi(channelId);
    const remaining = channels.filter((c) => c.id !== channelId);
    setChannels(remaining);
    if (activeChannel?.id === channelId) {
      navigate(
        remaining[0] ? `/channels/${activeServer.id}/${remaining[0].id}` : `/channels/${activeServer.id}`,
        { replace: true },
      );
    }
  };

  const handleKickMember = async (userId: string) => {
    if (!activeServer) {
      return;
    }
    await kickMemberApi(activeServer.id, userId);
    setMembers((prev) => prev.filter((m) => m.userId !== userId));
  };

  const handleChangeMemberRole = async (userId: string, role: 'ADMIN' | 'MEMBER') => {
    if (!activeServer) {
      return;
    }
    await changeMemberRoleApi(activeServer.id, userId, role);
    setMembers((prev) => prev.map((m) => (m.userId === userId ? { ...m, role } : m)));
  };

  // Fetch initial notifications and subscribe to live notification.created events.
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
          setNotificationsError(err instanceof Error ? err.message : 'Failed to load notifications.');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) {
      return;
    }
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
      setUnreadNotifications((count) => count + 1);
    };
    const onVoiceParticipants = (payload: {
      channelId: string;
      participants: VoiceParticipantState[];
    }) => {
      setVoiceParticipantCounts((prev) => {
        const next = new Map(prev);
        next.set(payload.channelId, payload.participants.length);
        return next;
      });
    };

    socket.on(SOCKET_EVENTS.NOTIFICATION_CREATED, onNotificationCreated);
    socket.on(VOICE_EVENTS.PARTICIPANTS, onVoiceParticipants);
    return () => {
      socket.off(SOCKET_EVENTS.NOTIFICATION_CREATED, onNotificationCreated);
      socket.off(VOICE_EVENTS.PARTICIPANTS, onVoiceParticipants);
    };
  }, [socket]);

  const handleMarkNotificationRead = async (notificationId: string) => {
    await markNotificationReadApi(notificationId);
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readAt: new Date().toISOString() } : n)),
    );
    setUnreadNotifications((count) => Math.max(0, count - 1));
  };

  const handleMarkAllNotificationsRead = async () => {
    await markAllNotificationsReadApi();
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    setUnreadNotifications(0);
  };

  const handleLogout = async () => {
    await logoutApi();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#313338] text-[#f2f3f5]">
      <ServerRail
        servers={servers}
        activeServerId={activeServer?.id ?? null}
        onSelectServer={(id) => navigate(`/channels/${id}`)}
        onOpenCreateServer={() => setShowCreateServer(true)}
      />

      <ChannelSidebar
        server={activeServer}
        channels={channels}
        activeChannelId={activeChannel?.id ?? null}
        voiceParticipantCounts={voiceParticipantCounts}
        user={user}
        myStatus={myStatus}
        onSelectChannel={(channelId) => {
          if (activeServer) {
            navigate(`/channels/${activeServer.id}/${channelId}`);
          }
        }}
        onCreateChannel={handleCreateChannel}
        onRenameChannel={handleRenameChannel}
        onDeleteChannel={handleDeleteChannel}
        onOpenInvites={() => setShowInvites(true)}
        onOpenWebhooks={() => setShowWebhooks(true)}
        onOpenNotifications={() => setShowNotifications(true)}
        onOpenFriends={() => setShowFriends(true)}
        onOpenSearch={() => setShowSearch(true)}
        onOpenStatus={() => setShowStatus(true)}
        unreadNotifications={unreadNotifications}
        onDeleteServer={handleDeleteServer}
        onLeaveServer={handleLeaveServer}
        onLogout={handleLogout}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        {error && (
          <div
            role="alert"
            className="m-3 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        {activeServer && activeChannel && user ? (
          activeChannel.type === 'VOICE' ? (
            <VoiceChannelPane channel={activeChannel} currentUserId={user.id} />
          ) : (
            <MessagePane channel={activeChannel} myRole={activeServer.role} currentUserId={user.id} />
          )
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            {isLoadingServers ? (
              <p className="text-sm text-[#949ba4]">Loading workspace…</p>
            ) : servers.length === 0 ? (
              <>
                <h1 className="text-xl font-semibold text-[#f2f3f5]">No servers yet</h1>
                <p className="mt-2 max-w-sm text-sm text-[#949ba4]">
                  Create your first server or join an existing one with an invite code to start chatting.
                </p>
                <div className="mt-5 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateServer(true)}
                    className="cursor-pointer rounded-md bg-[#5865f2] px-4 py-2 text-sm font-medium text-white hover:bg-[#4752c4]"
                  >
                    Create Server
                  </button>
                  <Link
                    to="/invite"
                    className="rounded-md bg-[#2b2d31] px-4 py-2 text-sm font-medium text-[#dbdee1] hover:bg-[#3f4147]"
                  >
                    Join by Invite
                  </Link>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#949ba4]">
                Select a channel to start chatting.
              </p>
            )}
          </div>
        )}
      </main>

      {activeServer && user && (
        <MemberList
          members={members}
          onlineUserIds={onlineUserIds}
          myRole={activeServer.role}
          currentUserId={user.id}
          onKickMember={handleKickMember}
          onChangeMemberRole={handleChangeMemberRole}
        />
      )}

      {showCreateServer && (
        <CreateServerModal
          onClose={() => setShowCreateServer(false)}
          onCreate={handleCreateServer}
        />
      )}

      {showInvites && activeServer && (
        <InviteModal
          serverId={activeServer.id}
          serverName={activeServer.name}
          onClose={() => setShowInvites(false)}
        />
      )}

      {showWebhooks && activeServer && (
        <WebhooksModal
          serverId={activeServer.id}
          serverName={activeServer.name}
          onClose={() => setShowWebhooks(false)}
        />
      )}

      {showNotifications && (
        <NotificationsModal
          notifications={notifications}
          unreadCount={unreadNotifications}
          error={notificationsError}
          onClose={() => setShowNotifications(false)}
          onMarkRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onJumpToChannel={(serverId, channelId) => navigate(`/channels/${serverId}/${channelId}`)}
        />
      )}

      {showFriends && (
        <FriendsModal
          onClose={() => setShowFriends(false)}
          onOpenDm={() => setShowFriends(false)}
        />
      )}

      {showSearch && (
        <SearchModal
          activeServerId={activeServer?.id}
          onClose={() => setShowSearch(false)}
          onSelectResult={(result) => {
            if (result.serverId) {
              navigate(`/channels/${result.serverId}/${result.channelId}`);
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
