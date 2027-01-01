// client/src/components/workspace/HomeCanvas.tsx
// Home screen hosting Friends (Online, All, Pending, Blocked, Add friend) and Direct messages.

import { MessageSquare, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { DmChannelPublic, FriendshipItem } from '@echosphere/shared';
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
  onOpenDm: (dm: DmChannelPublic) => void;
}

export default function HomeCanvas({ onOpenDm }: HomeCanvasProps) {
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [pending, setPending] = useState<FriendshipItem[]>([]);
  const [blocked, setBlocked] = useState<FriendshipItem[]>([]);
  const [dms, setDms] = useState<DmChannelPublic[]>([]);
  const [username, setUsername] = useState('');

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
  }, [loadData]);

  const handleAddFriend = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) return;
    try {
      await sendFriendRequestApi(trimmed);
      toast.success(`Friend request sent to ${trimmed}`);
      setUsername('');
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
    <div className="flex flex-1 flex-col overflow-y-auto bg-bg p-5 md:p-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-text">Home</h2>
          <p className="mt-1 text-sm text-text-muted">
            Manage friends and catch up in direct messages.
          </p>
        </div>

        <Tabs defaultValue="all">
          <TabsList className="flex-wrap">
            <TabsTrigger value="all">All ({friends.length})</TabsTrigger>
            <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
            <TabsTrigger value="blocked">Blocked ({blocked.length})</TabsTrigger>
            <TabsTrigger value="dms">Direct messages ({dms.length})</TabsTrigger>
            <TabsTrigger value="add">
              <UserPlus className="mr-1.5 h-3.5 w-3.5" />
              Add friend
            </TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4">
            {friends.length === 0 ? (
              <EmptyState
                icon={<UserPlus className="h-5 w-5" />}
                title="No friends yet"
                description="Send a friend request by username to start direct messaging."
              />
            ) : (
              <ul className="space-y-2">
                {friends.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-border bg-surface-1 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={item.user.username} size="md" />
                      <span className="font-medium text-text">{item.user.username}</span>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void startDm(item.user.id)}>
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
              <ul className="space-y-2">
                {pending.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-surface-1 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={item.user.username} size="md" />
                      <div>
                        <p className="font-medium text-text">{item.user.username}</p>
                        <p className="text-xs text-text-muted capitalize">{item.direction}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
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
              <ul className="space-y-2">
                {blocked.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[12px] border border-border bg-surface-1 px-4 py-3"
                  >
                    <span className="text-sm text-text-muted">{item.user.username}</span>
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

          <TabsContent value="dms" className="mt-4">
            {dms.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" />}
                title="No direct messages yet"
                description="Start a conversation from your friends list."
              />
            ) : (
              <ul className="space-y-2">
                {dms.map((dm) => (
                  <li key={dm.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDm(dm)}
                      className="flex w-full cursor-pointer items-center justify-between rounded-[12px] border border-border bg-surface-1 px-4 py-3 text-left transition hover:bg-surface-2"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={dm.name} size="md" />
                        <div>
                          <p className="font-medium text-text">{dm.name}</p>
                          <p className="text-xs text-text-muted">
                            {dm.participants.map((p) => p.username).join(', ')}
                          </p>
                        </div>
                      </div>
                      <MessageSquare className="h-4 w-4 text-text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="add" className="mt-4">
            <form
              onSubmit={(e) => void handleAddFriend(e)}
              className="flex flex-col gap-3 rounded-[14px] border border-border bg-surface-1 p-5 sm:flex-row"
            >
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter exact username…"
                required
              />
              <Button type="submit" className="shrink-0">
                Send Request
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
