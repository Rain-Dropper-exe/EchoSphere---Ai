// client/src/components/workspace/MessagePane.tsx
// Main chat area for the selected TEXT channel powered by V4 Socket.IO real-time events.
// Joins channel:<id> room, receives live message/typing updates, refetches missed messages on
// reconnect using cursor pagination, and keeps mutations on REST.

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ALLOWED_UPLOAD_CONTENT_TYPES,
  EditMessageRequestSchema,
  MAX_UPLOAD_BYTES,
  MESSAGE_PAGE_DEFAULT_LIMIT,
  SOCKET_EVENTS,
  SendMessageRequestSchema,
  hasPermission,
  type AttachmentPublic,
  type ChannelPublic,
  type DomainEvent,
  type MessagePublic,
  type ServerRole,
  type TypingUpdatePayload,
} from '@discord/shared';
import {
  confirmUploadApi,
  presignUploadApi,
  uploadFileToPresignedUrl,
} from '../../lib/v5Api';
import {
  addReactionApi,
  markChannelReadApi,
  removeReactionApi,
} from '../../lib/v6Api';
import {
  deleteMessageApi,
  editMessageApi,
  listMessagesApi,
  sendMessageApi,
} from '../../lib/workspaceApi';
import GifPickerModal from './GifPickerModal';
import { useSocket } from '../../providers/socketContext';

// Throttle outgoing typing:start events so every keystroke does not hit Socket.IO + Redis.
const TYPING_EMIT_THROTTLE_MS = 2000;
const QUICK_EMOJIS = ['👍', '❤️', '😂', '🎉'] as const;

interface MessagePaneProps {
  channel: ChannelPublic;
  myRole: ServerRole;
  currentUserId: string;
}

type ActiveTyper = {
  username: string;
  expiresAt: number;
};

export default function MessagePane({ channel, myRole, currentUserId }: MessagePaneProps) {
  const { socket, isConnected, reconnectCount } = useSocket();

  const [messages, setMessages] = useState<MessagePublic[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [attachmentsByMessage, setAttachmentsByMessage] = useState<
    Map<string, AttachmentPublic[]>
  >(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [typingUsers, setTypingUsers] = useState<Map<string, ActiveTyper>>(new Map());
  const lastTypingEmitRef = useRef<number>(0);

  const [replyTarget, setReplyTarget] = useState<MessagePublic | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [reactionsByMessage, setReactionsByMessage] = useState<
    Map<string, Map<string, Set<string>>>
  >(new Map());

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

  // Initial channel load (clear all channel-scoped state to prevent stale replies/reactions).
  useEffect(() => {
    setMessages([]);
    setNextCursor(null);
    setEditingId(null);
    setReplyTarget(null);
    setDraft('');
    setAttachmentsByMessage(new Map());
    setReactionsByMessage(new Map());
    setTypingUsers(new Map());
    void fetchLatest(true);
  }, [fetchLatest]);

  // After a socket reconnect, refetch latest page via REST to catch up on missed messages.
  useEffect(() => {
    if (reconnectCount > 0) {
      void fetchLatest(false);
    }
  }, [reconnectCount, fetchLatest]);

  // Join/leave channel room and subscribe to live message & typing events.
  useEffect(() => {
    if (!socket) {
      return;
    }

    socket.emit(SOCKET_EVENTS.CHANNEL_JOIN, { channelId: channel.id });

    const onMessageCreated = (event: Extract<DomainEvent, { type: 'message.created' }>) => {
      const incoming = event.payload.message;
      if (incoming.channelId !== channel.id) {
        return;
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) {
          return prev;
        }
        return [...prev, incoming].sort((a, b) => a.id.localeCompare(b.id));
      });
    };

    const onMessageUpdated = (event: Extract<DomainEvent, { type: 'message.updated' }>) => {
      const updated = event.payload.message;
      if (updated.channelId !== channel.id) {
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    };

    const onMessageDeleted = (event: Extract<DomainEvent, { type: 'message.deleted' }>) => {
      if (event.payload.channelId !== channel.id) {
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== event.payload.messageId));
    };

    const onTypingUpdate = (payload: TypingUpdatePayload) => {
      if (payload.channelId !== channel.id || payload.userId === currentUserId) {
        return;
      }
      setTypingUsers((prev) => {
        const next = new Map(prev);
        next.set(payload.userId, {
          username: payload.username,
          expiresAt: payload.expiresAt,
        });
        return next;
      });
    };

    const onReactionAdded = (event: Extract<DomainEvent, { type: 'reaction.added' }>) => {
      if (event.payload.channelId !== channel.id) {
        return;
      }
      setReactionsByMessage((prev) => {
        const next = new Map(prev);
        const byEmoji = new Map(next.get(event.payload.messageId) ?? []);
        const users = new Set(byEmoji.get(event.payload.emoji) ?? []);
        users.add(event.payload.userId);
        byEmoji.set(event.payload.emoji, users);
        next.set(event.payload.messageId, byEmoji);
        return next;
      });
    };

    const onReactionRemoved = (event: Extract<DomainEvent, { type: 'reaction.removed' }>) => {
      if (event.payload.channelId !== channel.id) {
        return;
      }
      setReactionsByMessage((prev) => {
        const next = new Map(prev);
        const byEmoji = new Map(next.get(event.payload.messageId) ?? []);
        const users = new Set(byEmoji.get(event.payload.emoji) ?? []);
        users.delete(event.payload.userId);
        if (users.size === 0) {
          byEmoji.delete(event.payload.emoji);
        } else {
          byEmoji.set(event.payload.emoji, users);
        }
        next.set(event.payload.messageId, byEmoji);
        return next;
      });
    };

    socket.on(SOCKET_EVENTS.MESSAGE_CREATED, onMessageCreated);
    socket.on(SOCKET_EVENTS.MESSAGE_UPDATED, onMessageUpdated);
    socket.on(SOCKET_EVENTS.MESSAGE_DELETED, onMessageDeleted);
    socket.on(SOCKET_EVENTS.TYPING_UPDATE, onTypingUpdate);
    socket.on(SOCKET_EVENTS.REACTION_ADDED, onReactionAdded);
    socket.on(SOCKET_EVENTS.REACTION_REMOVED, onReactionRemoved);

    return () => {
      socket.emit(SOCKET_EVENTS.CHANNEL_LEAVE, { channelId: channel.id });
      socket.off(SOCKET_EVENTS.MESSAGE_CREATED, onMessageCreated);
      socket.off(SOCKET_EVENTS.MESSAGE_UPDATED, onMessageUpdated);
      socket.off(SOCKET_EVENTS.MESSAGE_DELETED, onMessageDeleted);
      socket.off(SOCKET_EVENTS.TYPING_UPDATE, onTypingUpdate);
      socket.off(SOCKET_EVENTS.REACTION_ADDED, onReactionAdded);
      socket.off(SOCKET_EVENTS.REACTION_REMOVED, onReactionRemoved);
    };
  }, [socket, channel.id, currentUserId]);

  // Periodically prune expired typing indicators.
  useEffect(() => {
    if (typingUsers.size === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypingUsers((prev) => {
        let changed = false;
        const next = new Map(prev);
        for (const [id, info] of next.entries()) {
          if (info.expiresAt <= now) {
            next.delete(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [typingUsers.size]);

  const emitTypingIfNeeded = () => {
    if (!socket || !isConnected) {
      return;
    }
    const now = Date.now();
    if (now - lastTypingEmitRef.current >= TYPING_EMIT_THROTTLE_MS) {
      lastTypingEmitRef.current = now;
      socket.emit(SOCKET_EVENTS.TYPING_START, { channelId: channel.id });
    }
  };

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

  // Report the latest visible message as read to keep ReadState in sync.
  useEffect(() => {
    const newest = messages[messages.length - 1];
    if (!newest) {
      return;
    }
    void markChannelReadApi(channel.id, newest.id).catch(() => {
      // Non-critical background read receipt.
    });
  }, [channel.id, messages]);

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const existing = reactionsByMessage.get(messageId)?.get(emoji)?.has(currentUserId) ?? false;
    try {
      if (existing) {
        await removeReactionApi(messageId, emoji);
      } else {
        await addReactionApi(messageId, emoji);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update reaction.');
    }
  };

  const handleSend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = SendMessageRequestSchema.safeParse({
      content: draft,
      replyToId: replyTarget?.id,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Message cannot be empty.');
      return;
    }

    setIsSending(true);
    setError(null);
    try {
      const created = await sendMessageApi(channel.id, parsed.data);
      // Deduplicate in case message.created arrived over Socket.IO before the REST response resolved.
      setMessages((prev) => {
        if (prev.some((m) => m.id === created.id)) {
          return prev;
        }
        return [...prev, created];
      });
      setDraft('');
      setReplyTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    const allowed = ALLOWED_UPLOAD_CONTENT_TYPES as readonly string[];
    if (!allowed.includes(file.type)) {
      setError(`Unsupported file type (${file.type || 'unknown'}).`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(`File exceeds maximum size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`);
      return;
    }

    setIsUploading(true);
    setError(null);
    try {
      const contentType = file.type as (typeof ALLOWED_UPLOAD_CONTENT_TYPES)[number];
      // Step 1: Request a short-lived presigned PUT URL from the API.
      const presign = await presignUploadApi({
        filename: file.name,
        contentType,
        sizeBytes: file.size,
        purpose: 'attachment',
        channelId: channel.id,
      });

      // Step 2: Upload bytes directly to MinIO/S3 (bypassing the Express server).
      await uploadFileToPresignedUrl(presign.uploadUrl, file);

      // Step 3: Create the message and confirm the Attachment row linked to it.
      const messageText = draft.trim() || `Uploaded ${file.name}`;
      const created = await sendMessageApi(channel.id, { content: messageText });
      const confirmed = await confirmUploadApi({
        objectKey: presign.objectKey,
        filename: file.name,
        contentType,
        sizeBytes: file.size,
        purpose: 'attachment',
        messageId: created.id,
      });

      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      if (confirmed.attachment) {
        const attachment = confirmed.attachment;
        setAttachmentsByMessage((prev) => {
          const next = new Map(prev);
          const list = next.get(created.id) ?? [];
          next.set(created.id, [...list, attachment]);
          return next;
        });
      }
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload file.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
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

  const activeTyperNames = Array.from(typingUsers.values()).map((t) => t.username);
  const typingLabel =
    activeTyperNames.length === 1
      ? `${activeTyperNames[0]} is typing…`
      : activeTyperNames.length === 2
        ? `${activeTyperNames[0]} and ${activeTyperNames[1]} are typing…`
        : activeTyperNames.length > 2
          ? 'Several people are typing…'
          : '';

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-[#313338]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#1e1f22] px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-lg font-medium text-[#80848e]" aria-hidden="true">
            #
          </span>
          <h1 className="truncate text-sm font-semibold text-[#f2f3f5]">{channel.name}</h1>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
            isConnected ? 'text-[#23a55a]' : 'text-[#f0b232]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${isConnected ? 'bg-[#23a55a]' : 'bg-[#f0b232]'}`}
            aria-hidden="true"
          />
          {isConnected ? 'Live' : 'Reconnecting…'}
        </span>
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
                      <>
                        <p className="mt-0.5 break-words text-sm text-[#dbdee1]">
                          {message.content}
                        </p>
                        {(attachmentsByMessage.get(message.id) ?? []).map((att) =>
                          att.contentType.startsWith('image/') ? (
                            <a
                              key={att.id}
                              href={att.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-block overflow-hidden rounded-lg border border-[#3f4147]"
                            >
                              <img
                                src={att.downloadUrl}
                                alt={att.filename}
                                className="max-h-64 max-w-sm object-contain"
                              />
                            </a>
                          ) : (
                            <a
                              key={att.id}
                              href={att.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-flex items-center gap-2 rounded-md border border-[#3f4147] bg-[#2b2d31] px-3 py-1.5 text-xs text-[#00a8fc] hover:underline"
                            >
                              <span>{att.filename}</span>
                              <span className="text-[#949ba4]">
                                ({Math.ceil(att.sizeBytes / 1024)} KB)
                              </span>
                            </a>
                          ),
                        )}
                        {Array.from(reactionsByMessage.get(message.id)?.entries() ?? []).length >
                          0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {Array.from(reactionsByMessage.get(message.id)?.entries() ?? []).map(
                              ([emoji, users]) => {
                                const reacted = users.has(currentUserId);
                                return (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => void handleToggleReaction(message.id, emoji)}
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-xs ${
                                      reacted
                                        ? 'border-[#5865f2] bg-[#5865f2]/20 text-[#f2f3f5]'
                                        : 'border-[#3f4147] bg-[#2b2d31] text-[#dbdee1]'
                                    }`}
                                  >
                                    <span>{emoji}</span>
                                    <span>{users.size}</span>
                                  </button>
                                );
                              },
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => void handleToggleReaction(message.id, emoji)}
                          title={`React ${emoji}`}
                          className="cursor-pointer rounded bg-[#2b2d31] px-1 py-0.5 text-xs hover:bg-[#404249]"
                        >
                          {emoji}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setReplyTarget(message)}
                        className="cursor-pointer rounded bg-[#2b2d31] px-2 py-0.5 text-[11px] text-[#dbdee1] hover:bg-[#404249]"
                      >
                        Reply
                      </button>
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

      <form onSubmit={(e) => void handleSend(e)} className="shrink-0 px-4 pb-2 pt-2">
        {replyTarget && (
          <div className="mb-1.5 flex items-center justify-between rounded-t bg-[#2b2d31] px-3 py-1 text-xs text-[#b5bac1]">
            <span className="truncate">
              Replying to <strong className="text-[#f2f3f5]">{replyTarget.author.username}</strong>:{' '}
              {replyTarget.content}
            </span>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="ml-2 cursor-pointer text-[#949ba4] hover:text-white"
            >
              ×
            </button>
          </div>
        )}
        <div className="flex items-center gap-2 rounded-lg bg-[#383a40] px-3 py-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_UPLOAD_CONTENT_TYPES.join(',')}
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            title="Upload file (max 10 MB)"
            aria-label="Upload file"
            className="cursor-pointer rounded bg-[#2b2d31] px-2 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#404249] disabled:opacity-50"
          >
            {isUploading ? '…' : '+'}
          </button>
          <button
            type="button"
            onClick={() => setShowGifPicker(true)}
            title="Send a GIF"
            className="cursor-pointer rounded bg-[#2b2d31] px-2 py-1 text-[10px] font-bold text-[#dbdee1] hover:bg-[#404249]"
          >
            GIF
          </button>
          <input
            type="text"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (e.target.value.trim().length > 0) {
                emitTypingIfNeeded();
              }
            }}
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
        <p className="mt-1 h-4 px-1 text-[11px] text-[#949ba4]" aria-live="polite">
          {typingLabel}
        </p>
      </form>

      {showGifPicker && (
        <GifPickerModal
          onClose={() => setShowGifPicker(false)}
          onSelectGif={(gifUrl) => setDraft((prev) => (prev ? `${prev} ${gifUrl}` : gifUrl))}
        />
      )}
    </section>
  );
}
