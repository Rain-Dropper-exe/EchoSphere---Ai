// client/src/components/workspace/MessagePane.tsx
// Main chat area for the selected TEXT channel.
// Polls GET /api/v1/channels/:channelId/messages every 5s (replaced by Socket.IO in V4),
// supports cursor pagination ("Load older"), sending, author-only editing, and RBAC delete.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EditMessageRequestSchema,
  MESSAGE_PAGE_DEFAULT_LIMIT,
  SendMessageRequestSchema,
  hasPermission,
  type ChannelPublic,
  type MessagePublic,
  type ServerRole,
} from '@discord/shared';
import {
  deleteMessageApi,
  editMessageApi,
  listMessagesApi,
  sendMessageApi,
} from '../../lib/workspaceApi';

// V3 uses 5-second REST polling before Socket.IO arrives in V4.
const MESSAGE_POLL_INTERVAL_MS = 5000;

interface MessagePaneProps {
  channel: ChannelPublic;
  myRole: ServerRole;
  currentUserId: string;
}

export default function MessagePane({ channel, myRole, currentUserId }: MessagePaneProps) {
  const [messages, setMessages] = useState<MessagePublic[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const canDeleteAny = hasPermission(myRole, 'message:delete_any');

  const fetchLatest = useCallback(
    async (showSpinner: boolean) => {
      if (showSpinner) {
        setIsLoading(true);
      }
      try {
        const page = await listMessagesApi(channel.id, { limit: MESSAGE_PAGE_DEFAULT_LIMIT });
        // Server returns newest first; reverse so chat reads oldest (top) to newest (bottom).
        const chronological = [...page.messages].reverse();
        setMessages((prev) => {
          if (showSpinner || prev.length === 0) {
            return chronological;
          }
          // Merge latest page into existing loaded history so older paginated messages stay visible.
          const latestMap = new Map(chronological.map((m) => [m.id, m]));
          const olderKept = prev.filter((m) => !latestMap.has(m.id));
          return [...olderKept, ...chronological].sort((a, b) => a.id.localeCompare(b.id));
        });
        if (showSpinner) {
          setNextCursor(page.nextCursor);
        }
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load messages.');
      } finally {
        if (showSpinner) {
          setIsLoading(false);
        }
      }
    },
    [channel.id],
  );

  useEffect(() => {
    setMessages([]);
    setNextCursor(null);
    setEditingId(null);
    void fetchLatest(true);

    const timer = window.setInterval(() => {
      void fetchLatest(false);
    }, MESSAGE_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [fetchLatest]);

  const handleLoadOlder = async () => {
    if (!nextCursor || isLoadingOlder) {
      return;
    }
    setIsLoadingOlder(true);
    try {
      const page = await listMessagesApi(channel.id, {
        before: nextCursor,
        limit: MESSAGE_PAGE_DEFAULT_LIMIT,
      });
      const olderChronological = [...page.messages].reverse();
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = olderChronological.filter((m) => !existingIds.has(m.id));
        return [...uniqueOlder, ...prev];
      });
      setNextCursor(page.nextCursor);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load older messages.');
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = SendMessageRequestSchema.safeParse({ content: draft });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Message cannot be empty.');
      return;
    }

    setIsSending(true);
    setError(null);
    try {
      const created = await sendMessageApi(channel.id, parsed.data);
      setMessages((prev) => [...prev, created]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const handleEditSubmit = async (event: FormEvent<HTMLFormElement>, messageId: string) => {
    event.preventDefault();
    const parsed = EditMessageRequestSchema.safeParse({ content: editDraft });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Message cannot be empty.');
      return;
    }

    try {
      const updated = await editMessageApi(messageId, parsed.data);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to edit message.');
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      await deleteMessageApi(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete message.');
    }
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-[#313338]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#1e1f22] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-lg font-medium text-[#80848e]" aria-hidden="true">
            #
          </span>
          <h1 className="truncate text-sm font-semibold text-[#f2f3f5]">{channel.name}</h1>
        </div>
        <span className="text-[11px] text-[#949ba4]">Auto-refresh: 5s</span>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {error && (
          <div
            role="alert"
            className="mb-3 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        {nextCursor && (
          <div className="mb-4 flex justify-center">
            <button
              type="button"
              onClick={() => void handleLoadOlder()}
              disabled={isLoadingOlder}
              className="cursor-pointer rounded-md bg-[#2b2d31] px-3 py-1.5 text-xs font-medium text-[#dbdee1] hover:bg-[#3f4147] disabled:opacity-60"
            >
              {isLoadingOlder ? 'Loading…' : 'Load older messages'}
            </button>
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-[#949ba4]">Loading messages…</p>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-base font-semibold text-[#f2f3f5]">Welcome to #{channel.name}</p>
            <p className="mt-1 text-sm text-[#949ba4]">
              No messages yet. Start the conversation below!
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {messages.map((message) => {
              const isAuthor = message.authorId === currentUserId;
              const canDelete = isAuthor || canDeleteAny;
              const isEditing = editingId === message.id;

              return (
                <li
                  key={message.id}
                  className="group flex items-start gap-3 rounded-md px-2 py-1 hover:bg-[#2e3035]"
                >
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#5865f2] text-xs font-bold text-white"
                    aria-hidden="true"
                  >
                    {message.author.username.slice(0, 2).toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-semibold text-[#f2f3f5]">
                        {message.author.username}
                      </span>
                      {message.author.isBot && (
                        <span className="rounded bg-[#5865f2] px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                          Bot
                        </span>
                      )}
                      <time
                        dateTime={message.createdAt}
                        className="text-[11px] text-[#949ba4]"
                      >
                        {new Date(message.createdAt).toLocaleString()}
                      </time>
                      {message.editedAt && (
                        <span className="text-[10px] text-[#949ba4]">(edited)</span>
                      )}
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={(e) => void handleEditSubmit(e, message.id)}
                        className="mt-1 space-y-1.5"
                      >
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          autoFocus
                          className="w-full rounded bg-[#1e1f22] px-3 py-1.5 text-sm text-[#f2f3f5] outline-none ring-1 ring-[#5865f2]"
                        />
                        <div className="flex gap-2 text-xs">
                          <button
                            type="submit"
                            className="cursor-pointer rounded bg-[#5865f2] px-2.5 py-0.5 font-medium text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditDraft('');
                            }}
                            className="cursor-pointer text-[#949ba4] hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <p className="mt-0.5 break-words text-sm text-[#dbdee1]">
                        {message.content}
                      </p>
                    )}
                  </div>

                  {!isEditing && (isAuthor || canDelete) && (
                    <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                      {isAuthor && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(message.id);
                            setEditDraft(message.content);
                          }}
                          className="cursor-pointer rounded bg-[#2b2d31] px-2 py-0.5 text-[11px] text-[#dbdee1] hover:bg-[#404249]"
                        >
                          Edit
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(message.id)}
                          className="cursor-pointer rounded bg-[#2b2d31] px-2 py-0.5 text-[11px] text-[#f27477] hover:bg-[#da373c] hover:text-white"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={(e) => void handleSend(e)} className="shrink-0 px-4 pb-5 pt-2">
        <div className="flex items-center gap-2 rounded-lg bg-[#383a40] px-3 py-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message #${channel.name}`}
            aria-label={`Message #${channel.name}`}
            className="flex-1 bg-transparent text-sm text-[#f2f3f5] placeholder-[#80848e] outline-none"
          />
          <button
            type="submit"
            disabled={isSending || draft.trim().length === 0}
            className="cursor-pointer rounded-md bg-[#5865f2] px-3 py-1 text-xs font-medium text-white transition hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </section>
  );
}
