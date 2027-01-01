// client/src/components/workspace/ChannelSidebar.tsx
// Middle sidebar showing the active server's header, role-gated server actions, TEXT channel list,
// inline channel creation/rename/delete for ADMIN/OWNER, and the bottom signed-in user bar.

import { useState, type FormEvent } from 'react';
import {
  CreateChannelRequestSchema,
  RenameChannelRequestSchema,
  hasPermission,
  type ChannelPublic,
  type ChannelType,
  type ServerSummary,
  type UserPublic,
  type UserStatusResponse,
} from '@echosphere/shared';

interface ChannelSidebarProps {
  server: ServerSummary | null;
  channels: ChannelPublic[];
  activeChannelId: string | null;
  voiceParticipantCounts: Map<string, number>;
  user: UserPublic | null;
  myStatus: UserStatusResponse | null;
  onSelectChannel: (channelId: string) => void;
  onCreateChannel: (name: string, type: ChannelType) => Promise<void>;
  onRenameChannel: (channelId: string, name: string) => Promise<void>;
  onDeleteChannel: (channelId: string) => Promise<void>;
  onOpenInvites: () => void;
  onOpenWebhooks: () => void;
  onOpenNotifications: () => void;
  onOpenFriends: () => void;
  onOpenSearch: () => void;
  onOpenStatus: () => void;
  unreadNotifications: number;
  onDeleteServer: () => Promise<void>;
  onLeaveServer: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export default function ChannelSidebar({
  server,
  channels,
  activeChannelId,
  voiceParticipantCounts,
  user,
  myStatus,
  onSelectChannel,
  onCreateChannel,
  onRenameChannel,
  onDeleteChannel,
  onOpenInvites,
  onOpenWebhooks,
  onOpenNotifications,
  onOpenFriends,
  onOpenSearch,
  onOpenStatus,
  unreadNotifications,
  onDeleteServer,
  onLeaveServer,
  onLogout,
}: ChannelSidebarProps) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState<ChannelType>('TEXT');
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [editChannelName, setEditChannelName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const canManageChannels = server ? hasPermission(server.role, 'channel:manage') : false;
  const canManageInvites = server ? hasPermission(server.role, 'invite:manage') : false;
  const canDeleteServer = server ? hasPermission(server.role, 'server:delete') : false;

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError(null);
    const parsed = CreateChannelRequestSchema.safeParse({
      name: newChannelName,
      type: newChannelType,
    });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Invalid channel name.');
      return;
    }
    try {
      await onCreateChannel(parsed.data.name, parsed.data.type);
      setNewChannelName('');
      setNewChannelType('TEXT');
      setShowCreateForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create channel.');
    }
  };

  const handleRenameSubmit = async (event: FormEvent<HTMLFormElement>, channelId: string) => {
    event.preventDefault();
    setActionError(null);
    const parsed = RenameChannelRequestSchema.safeParse({ name: editChannelName });
    if (!parsed.success) {
      setActionError(parsed.error.issues[0]?.message ?? 'Invalid channel name.');
      return;
    }
    try {
      await onRenameChannel(channelId, parsed.data.name);
      setEditingChannelId(null);
      setEditChannelName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to rename channel.');
    }
  };

  return (
    <aside className="flex w-60 shrink-0 flex-col bg-[#2b2d31]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#1e1f22] px-4">
        <h2 className="truncate text-sm font-semibold text-[#f2f3f5]">
          {server ? server.name : 'EchoSphere'}
        </h2>
        {server && (
          <span className="rounded bg-[#1e1f22] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[#949ba4]">
            {server.role}
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        {server ? (
          <>
            {(canManageInvites || canDeleteServer || server.role !== 'OWNER') && (
              <div className="mb-3 flex flex-wrap gap-1.5 px-1">
                {canManageInvites && (
                  <button
                    type="button"
                    onClick={onOpenInvites}
                    className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#3f4147]"
                  >
                    Invites
                  </button>
                )}
                {canManageInvites && (
                  <button
                    type="button"
                    onClick={onOpenWebhooks}
                    className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#3f4147]"
                  >
                    Webhooks
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#3f4147]"
                >
                  Inbox
                  {unreadNotifications > 0 && (
                    <span className="rounded-full bg-[#da373c] px-1.5 text-[10px] font-bold text-white">
                      {unreadNotifications}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenFriends}
                  className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#3f4147]"
                >
                  Friends
                </button>
                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#3f4147]"
                >
                  Search
                </button>
                {server.role !== 'OWNER' && (
                  <button
                    type="button"
                    onClick={() => void onLeaveServer()}
                    className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#f27477] hover:bg-[#da373c]/20"
                  >
                    Leave
                  </button>
                )}
                {canDeleteServer && (
                  <button
                    type="button"
                    onClick={() => void onDeleteServer()}
                    className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs font-medium text-[#f27477] hover:bg-[#da373c]/20"
                  >
                    Delete Server
                  </button>
                )}
              </div>
            )}

            <div className="mb-1 flex items-center justify-between px-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#949ba4]">
                Text Channels
              </span>
              {canManageChannels && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm((prev) => !prev);
                    setActionError(null);
                  }}
                  title="Create channel"
                  aria-label="Create channel"
                  className="cursor-pointer text-base leading-none text-[#949ba4] hover:text-[#f2f3f5]"
                >
                  +
                </button>
              )}
            </div>

            {actionError && (
              <p className="mx-1 mb-2 rounded bg-[#da373c]/15 px-2 py-1 text-[11px] text-[#f27477]">
                {actionError}
              </p>
            )}

            {showCreateForm && canManageChannels && (
              <form onSubmit={(e) => void handleCreateSubmit(e)} className="mb-2 space-y-1 px-1">
                <input
                  type="text"
                  value={newChannelName}
                  onChange={(e) => setNewChannelName(e.target.value)}
                  placeholder={newChannelType === 'VOICE' ? 'voice-lounge' : 'new-channel'}
                  autoFocus
                  className="w-full rounded border border-[#5865f2] bg-[#1e1f22] px-2 py-1 text-xs text-[#f2f3f5] outline-none"
                />
                <div className="flex items-center justify-between gap-1">
                  <select
                    value={newChannelType}
                    onChange={(e) => setNewChannelType(e.target.value as ChannelType)}
                    className="rounded bg-[#1e1f22] px-1.5 py-0.5 text-[11px] text-[#dbdee1] outline-none"
                  >
                    <option value="TEXT">Text</option>
                    <option value="VOICE">Voice</option>
                  </select>
                  <div className="flex gap-1">
                    <button
                      type="submit"
                      className="cursor-pointer rounded bg-[#5865f2] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#4752c4]"
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowCreateForm(false);
                        setNewChannelName('');
                      }}
                      className="cursor-pointer rounded px-2 py-0.5 text-[11px] text-[#949ba4] hover:text-[#f2f3f5]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}

            <ul className="space-y-0.5">
              {channels.map((channel) => {
                const isActive = channel.id === activeChannelId;
                const isEditing = editingChannelId === channel.id;

                if (isEditing) {
                  return (
                    <li key={channel.id} className="px-1 py-0.5">
                      <form onSubmit={(e) => void handleRenameSubmit(e, channel.id)}>
                        <input
                          type="text"
                          value={editChannelName}
                          onChange={(e) => setEditChannelName(e.target.value)}
                          autoFocus
                          className="w-full rounded border border-[#5865f2] bg-[#1e1f22] px-2 py-1 text-xs text-[#f2f3f5] outline-none"
                        />
                        <div className="mt-1 flex gap-1">
                          <button
                            type="submit"
                            className="cursor-pointer rounded bg-[#5865f2] px-2 py-0.5 text-[11px] text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingChannelId(null)}
                            className="cursor-pointer rounded px-2 py-0.5 text-[11px] text-[#949ba4]"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    </li>
                  );
                }

                return (
                  <li key={channel.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectChannel(channel.id)}
                      className={`flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded px-2 py-1.5 text-left text-sm transition ${
                        isActive
                          ? 'bg-[#404249] font-medium text-[#f2f3f5]'
                          : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
                      }`}
                    >
                      <span className="text-[#80848e]" aria-hidden="true">
                        {channel.type === 'VOICE' ? '🔊' : '#'}
                      </span>
                      <span className="truncate">{channel.name}</span>
                      {channel.type === 'VOICE' &&
                        (voiceParticipantCounts.get(channel.id) ?? 0) > 0 && (
                          <span className="ml-auto rounded-full bg-[#23a55a]/20 px-1.5 text-[10px] font-semibold text-[#23a55a]">
                            {voiceParticipantCounts.get(channel.id)}
                          </span>
                        )}
                    </button>

                    {canManageChannels && (
                      <div className="hidden shrink-0 items-center gap-0.5 pr-1 group-hover:flex">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingChannelId(channel.id);
                            setEditChannelName(channel.name);
                          }}
                          title="Rename channel"
                          className="cursor-pointer rounded px-1 text-[11px] text-[#949ba4] hover:text-[#f2f3f5]"
                        >
                          ✎
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteChannel(channel.id)}
                          title="Delete channel"
                          className="cursor-pointer rounded px-1 text-[11px] text-[#949ba4] hover:text-[#f27477]"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="px-2 text-xs text-[#949ba4]">Select or create a server to view channels.</p>
        )}
      </div>

      <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 bg-[#232428] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5865f2] text-xs font-bold text-white"
            aria-hidden="true"
          >
            {user ? user.username.slice(0, 2).toUpperCase() : '?'}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#f2f3f5]">
              {user?.username ?? 'Loading…'}
            </p>
            <p className="truncate text-[10px] text-[#949ba4]">
              {myStatus?.statusText ||
                (myStatus?.activityText
                  ? `${myStatus.activityType ?? 'CUSTOM'} ${myStatus.activityText}`
                  : user?.email ?? '')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenStatus}
            title="Set status"
            className="cursor-pointer rounded px-1.5 py-1 text-[10px] font-medium text-[#b5bac1] hover:bg-[#35373c] hover:text-white"
          >
            Status
          </button>
          <button
            type="button"
            onClick={() => void onLogout()}
            title="Log out"
            className="cursor-pointer rounded px-1.5 py-1 text-[10px] font-medium text-[#b5bac1] hover:bg-[#35373c] hover:text-white"
          >
            Out
          </button>
        </div>
      </div>
    </aside>
  );
}
