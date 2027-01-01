// client/src/components/workspace/HomeCanvas.tsx
// Top-Shelf Studio 2-column Bento Home Dashboard.
// Features unmistakable color-coded Quick Actions (big Teal "+ Add Friend", Amber "Create Space",
// "Join Invite"), rich Friends/Pending/Blocked cards, and a Direct Messages card.

import { Compass, MessageSquare, Plus, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { TERMS, type DmChannelPublic, type FriendshipItem } from '@echosphere/shared';
import {
  acceptFriendRequestApi,
  blockUserApi,
  createDmApi,
  declineFriendRequestApi,
  listDmsApi,
  listFriendsApi,
  removeFriendApi,
  sendFriendRequestApi,
} from '../../lib/v6Api';
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '../../ui';

interface HomeCanvasProps {
  refreshSignal?: number;
  onOpenDm: (dm: DmChannelPublic) => void;
  onCreateSpace?: () => void;
  onJoinInvite?: () => void;
}

export default function HomeCanvas({
  refreshSignal = 0,
  onOpenDm,
  onCreateSpace,
  onJoinInvite,
}: HomeCanvasProps) {
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [pending, setPending] = useState<FriendshipItem[]>([]);
  const [blocked, setBlocked] = useState<FriendshipItem[]>([]);
  const [dms, setDms] = useState<DmChannelPublic[]>([]);
  const [username, setUsername] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [friendData, dmList] = await Promise.all([listFriendsApi(), listDmsApi()]);
      setFriends(friendData.friends);
      setPending(friendData.pending);
      setBlocked(friendData.blocked);
      setDms(dmList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load Home.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshSignal]);

  const handleAddFriend = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) return;
    try {
      await sendFriendRequestApi(trimmed);
      toast.success(`Friend request sent to ${trimmed}`);
      setUsername('');
      setShowAddForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send request.');
    }
  };

  const startDm = async (userId: string) => {
    try {
      const dm = await createDmApi({ recipientUserIds: [userId] });
      onOpenDm(dm);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open direct message.');
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-4 md:p-6">
      <div className="mx-auto w-full max-w-6xl space-y-5">
        {/* Hero Quick Actions Strip — big, friendly, unmistakable colors */}
        <section className="rounded-[20px] border border-border/80 bg-surface-1/90 p-5 shadow-card md:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-text md:text-3xl">
                Welcome to your Hub
              </h1>
              <p className="mt-1 text-sm text-text-muted">
                Start a conversation, connect with friends, or jump into a {TERMS.server.toLowerCase()}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Big, unmistakable solid Teal "+ Add Friend" button */}
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-accent-2 px-5 text-sm font-bold text-[#07211d] shadow-pill transition hover:brightness-110 active:scale-[0.98] [[data-theme=paper]_&]:text-white"
              >
                <UserPlus className="h-4.5 w-4.5" />
                Add Friend
              </button>

              {onCreateSpace && (
                <Button size="lg" className="h-11 rounded-full px-5" onClick={onCreateSpace}>
                  <Plus className="h-4 w-4" />
                  Create {TERMS.server}
                </Button>
              )}

              {onJoinInvite && (
                <Button
                  size="lg"
                  variant="secondary"
                  className="h-11 rounded-full px-5"
                  onClick={onJoinInvite}
                >
                  <Compass className="h-4 w-4" />
                  Join Invite
                </Button>
              )}
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={(e) => void handleAddFriend(e)}
              className="mt-5 flex flex-col gap-2.5 rounded-[16px] border border-accent-2/40 bg-accent-2-soft/50 p-3.5 sm:flex-row sm:items-center"
            >
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Type an exact username (e.g. alex_studio)…"
                autoFocus
                required
                className="bg-bg"
              />
              <Button type="submit" variant="teal" className="h-10 shrink-0 rounded-full px-5">
                Send Request
              </Button>
            </form>
          )}
        </section>

        {/* 2-Column Bento Grid: Friends + Direct Messages */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Bento Card: Friends & Requests */}
          <section className="rounded-[20px] border border-border/80 bg-surface-1/90 p-5 shadow-card lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4.5 w-4.5 text-accent-2" />
                <h2 className="font-display text-lg font-semibold text-text">People</h2>
              </div>
              {pending.length > 0 && (
                <Badge variant="accent">{pending.length} pending</Badge>
              )}
            </div>

            <Tabs defaultValue="all">
              <TabsList className="w-full justify-start flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <TabsTrigger value="all" className="shrink-0 px-2.5 text-xs sm:px-3 sm:text-sm">
                  Friends ({friends.length})
                </TabsTrigger>
                <TabsTrigger value="pending" className="shrink-0 px-2.5 text-xs sm:px-3 sm:text-sm">
                  Requests ({pending.length})
                </TabsTrigger>
                <TabsTrigger value="blocked" className="shrink-0 px-2.5 text-xs sm:px-3 sm:text-sm">
                  Blocked ({blocked.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="all" className="mt-4">
                {friends.length === 0 ? (
                  <EmptyState
                    icon={<UserPlus className="h-5 w-5 text-accent-2" />}
                    title="Your circle is empty"
                    description="Click the teal Add Friend button above to invite someone by username."
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {friends.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border bg-bg p-3 transition hover:border-accent-2/40"
                      >
                        <div className="flex items-center gap-3">
                          <Avatar name={item.user.username} size="md" />
                          <span className="font-semibold text-text">{item.user.username}</span>
                        </div>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="teal" onClick={() => void startDm(item.user.id)}>
                            <MessageSquare className="h-3.5 w-3.5" /> Message
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void removeFriendApi(item.user.id).then(loadData)}
                          >
                            Remove
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => void blockUserApi(item.user.id).then(loadData)}
                          >
                            Block
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="pending" className="mt-4">
                {pending.length === 0 ? (
                  <EmptyState title="All caught up" description="No pending friend requests." />
                ) : (
                  <ul className="space-y-2.5">
                    {pending.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-[14px] border border-border bg-bg p-3"
                      >
                        <div className="flex items-center gap-3">
                          <Avatar name={item.user.username} size="md" />
                          <div>
                            <p className="font-semibold text-text">{item.user.username}</p>
                            <p className="text-xs text-text-muted capitalize">{item.direction}</p>
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          {item.direction === 'incoming' && (
                            <Button
                              size="sm"
                              variant="teal"
                              onClick={() => void acceptFriendRequestApi(item.id).then(loadData)}
                            >
                              Accept
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void declineFriendRequestApi(item.id).then(loadData)}
                          >
                            {item.direction === 'incoming' ? 'Decline' : 'Cancel'}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="blocked" className="mt-4">
                {blocked.length === 0 ? (
                  <EmptyState title="No blocked users" />
                ) : (
                  <ul className="space-y-2.5">
                    {blocked.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-[14px] border border-border bg-bg p-3"
                      >
                        <span className="text-sm font-medium text-text-muted">{item.user.username}</span>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void removeFriendApi(item.user.id).then(loadData)}
                        >
                          Unblock
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
            </Tabs>
          </section>

          {/* Right Bento Card: Direct Messages */}
          <section className="rounded-[20px] border border-border/80 bg-surface-1/90 p-5 shadow-card lg:col-span-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4.5 w-4.5 text-accent" />
                <h2 className="font-display text-lg font-semibold text-text">Direct Messages</h2>
              </div>
              <Badge variant="default">{dms.length}</Badge>
            </div>

            {dms.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-5 w-5 text-accent" />}
                title="No conversations yet"
                description="Pick a friend in People and press Message to start chatting."
              />
            ) : (
              <ul className="space-y-2">
                {dms.map((dm) => (
                  <li key={dm.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDm(dm)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-[14px] border border-border bg-bg p-3 text-left transition hover:border-accent/50 hover:bg-surface-2"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={dm.name} size="md" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-text">{dm.name}</p>
                          <p className="truncate text-xs text-text-muted">
                            {dm.participants.map((p) => p.username).join(', ')}
                          </p>
                        </div>
                      </div>
                      <MessageSquare className="h-4 w-4 shrink-0 text-text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
