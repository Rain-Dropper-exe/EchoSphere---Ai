// client/src/components/workspace/FriendsModal.tsx
// Friends, pending requests, and block-list manager with quick "Message" (start DM) actions.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { DmChannelPublic, FriendshipItem } from '@echosphere/shared';
import {
  acceptFriendRequestApi,
  blockUserApi,
  createDmApi,
  declineFriendRequestApi,
  listFriendsApi,
  removeFriendApi,
  sendFriendRequestApi,
} from '../../lib/v6Api';

interface FriendsModalProps {
  onClose: () => void;
  onOpenDm: (dm: DmChannelPublic) => void;
}

export default function FriendsModal({ onClose, onOpenDm }: FriendsModalProps) {
  const [friends, setFriends] = useState<FriendshipItem[]>([]);
  const [pending, setPending] = useState<FriendshipItem[]>([]);
  const [blocked, setBlocked] = useState<FriendshipItem[]>([]);
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    try {
      const data = await listFriendsApi();
      setFriends(data.friends);
      setPending(data.pending);
      setBlocked(data.blocked);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load friends.');
    }
  }, []);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const handleSendRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);
    try {
      await sendFriendRequestApi(username.trim());
      setStatusMessage(`Friend request sent to ${username.trim()}.`);
      setUsername('');
      await loadFriends();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send friend request.');
    }
  };

  const handleStartDm = async (userId: string) => {
    try {
      const dm = await createDmApi({ recipientUserIds: [userId] });
      onOpenDm(dm);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open direct message.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="friends-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h2 id="friends-title" className="text-lg font-semibold text-[#f2f3f5]">
            Friends &amp; Direct Messages
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded bg-[#313338] px-3 py-1.5 text-xs font-medium text-[#dbdee1] hover:bg-[#404249]"
          >
            Close
          </button>
        </div>

        <form onSubmit={(e) => void handleSendRequest(e)} className="mt-4 flex gap-2">
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Add friend by username"
            required
            className="flex-1 rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
          />
          <button
            type="submit"
            className="cursor-pointer rounded-md bg-[#5865f2] px-4 py-2 text-xs font-medium text-white hover:bg-[#4752c4]"
          >
            Send Request
          </button>
        </form>

        {error && (
          <p className="mt-3 rounded bg-[#da373c]/15 px-3 py-2 text-xs text-[#f27477]">{error}</p>
        )}
        {statusMessage && (
          <p className="mt-3 rounded bg-[#23a55a]/15 px-3 py-2 text-xs text-[#a3f7c4]">
            {statusMessage}
          </p>
        )}

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#949ba4]">
            Friends ({friends.length})
          </h3>
          {friends.length === 0 ? (
            <p className="text-xs text-[#949ba4]">No friends added yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {friends.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded bg-[#232428] px-3 py-2"
                >
                  <span className="text-sm text-[#f2f3f5]">{item.user.username}</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleStartDm(item.user.id)}
                      className="cursor-pointer rounded bg-[#5865f2] px-2.5 py-1 text-xs text-white"
                    >
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeFriendApi(item.user.id).then(loadFriends)}
                      className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs text-[#dbdee1]"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => void blockUserApi(item.user.id).then(loadFriends)}
                      className="cursor-pointer rounded bg-[#da373c]/20 px-2 py-1 text-xs text-[#f27477]"
                    >
                      Block
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#949ba4]">
            Pending ({pending.length})
          </h3>
          {pending.length === 0 ? (
            <p className="text-xs text-[#949ba4]">No pending requests.</p>
          ) : (
            <ul className="space-y-1.5">
              {pending.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded bg-[#232428] px-3 py-2"
                >
                  <span className="text-sm text-[#f2f3f5]">
                    {item.user.username}{' '}
                    <span className="text-[11px] text-[#949ba4]">({item.direction})</span>
                  </span>
                  <div className="flex gap-1.5">
                    {item.direction === 'incoming' && (
                      <button
                        type="button"
                        onClick={() => void acceptFriendRequestApi(item.id).then(loadFriends)}
                        className="cursor-pointer rounded bg-[#23a55a] px-2.5 py-1 text-xs text-white"
                      >
                        Accept
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void declineFriendRequestApi(item.id).then(loadFriends)}
                      className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs text-[#dbdee1]"
                    >
                      {item.direction === 'incoming' ? 'Decline' : 'Cancel'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {blocked.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#949ba4]">
              Blocked ({blocked.length})
            </h3>
            <ul className="space-y-1.5">
              {blocked.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded bg-[#232428] px-3 py-2"
                >
                  <span className="text-sm text-[#949ba4]">{item.user.username}</span>
                  <button
                    type="button"
                    onClick={() => void removeFriendApi(item.user.id).then(loadFriends)}
                    className="cursor-pointer rounded bg-[#313338] px-2 py-1 text-xs text-[#dbdee1]"
                  >
                    Unblock
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
