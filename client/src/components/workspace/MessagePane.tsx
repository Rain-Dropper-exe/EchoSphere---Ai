// client/src/components/workspace/MessagePane.tsx
// Virtualized chat room powered by @tanstack/react-virtual and Socket.IO real-time events.
// Collapses consecutive messages (<5 min), highlights own messages with a soft amber tint,
// renders curved reply lines, hover toolbar + right-click ContextMenu (no dead buttons!),
// Cozy/Compact density, Skeleton loading, and auto-growing composer with uploads & GIFs.

import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ImagePlus,
  MessageSquare,
  Pencil,
  Pin,
  Reply,
  SendHorizontal,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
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
} from '@echosphere/shared';
import {
  confirmUploadApi,
  presignUploadApi,
  uploadFileToPresignedUrl,
} from '../../lib/v5Api';
import { createThreadApi, pinMessageApi } from '../../lib/p5Api';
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
import { useSocket } from '../../providers/socketContext';
import { useThemeStore } from '../../stores/themeStore';
import {
  Avatar,
  Badge,
  Button,
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
  EmptyState,
  IconButton,
  Skeleton,
  cn,
  toast,
} from '../../ui';
import GifPickerModal from './GifPickerModal';

const TYPING_EMIT_THROTTLE_MS = 2000;
const COLLAPSE_WINDOW_MS = 5 * 60 * 1000;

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
  const density = useThemeStore((s) => s.density);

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

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<MessagePublic | null>(null);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [reactionsByMessage, setReactionsByMessage] = useState<
    Map<string, Map<string, Set<string>>>
  >(new Map());

  const [typingUsers, setTypingUsers] = useState<Map<string, ActiveTyper>>(new Map());
  const lastTypingEmitRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const canDeleteAny = hasPermission(myRole, 'message:delete_any');

  // @tanstack/react-virtual keeps DOM size small even with thousands of messages.
  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: () => (density === 'compact' ? 32 : 56),
    overscan: 12,
  });

  const fetchLatest = useCallback(
    async (showSpinner: boolean) => {
      if (showSpinner) {
        setIsLoading(true);
      }
      try {
        const page = await listMessagesApi(channel.id, { limit: MESSAGE_PAGE_DEFAULT_LIMIT });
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

  // Reset all channel-scoped state cleanly when switching rooms.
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

  useEffect(() => {
    if (reconnectCount > 0) {
      void fetchLatest(false);
    }
  }, [reconnectCount, fetchLatest]);

  // Auto-grow composer height up to 160px.
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  useEffect(() => {
    if (!socket) {
      return;
    }
    socket.emit(SOCKET_EVENTS.CHANNEL_JOIN, { channelId: channel.id });

    const onMessageCreated = (payload: Extract<DomainEvent, { type: 'message.created' }>['payload']) => {
      const incoming = payload.message;
      if (incoming.channelId !== channel.id) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) return prev;
        return [...prev, incoming].sort((a, b) => a.id.localeCompare(b.id));
      });
    };

    const onMessageUpdated = (payload: Extract<DomainEvent, { type: 'message.updated' }>['payload']) => {
      const updated = payload.message;
      if (updated.channelId !== channel.id) return;
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    };

    const onMessageDeleted = (payload: Extract<DomainEvent, { type: 'message.deleted' }>['payload']) => {
      if (payload.channelId !== channel.id) return;
      setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
    };

    const onTypingUpdate = (payload: TypingUpdatePayload) => {
      if (payload.channelId !== channel.id || payload.userId === currentUserId) return;
      setTypingUsers((prev) => {
        const next = new Map(prev);
        next.set(payload.userId, { username: payload.username, expiresAt: payload.expiresAt });
        return next;
      });
    };

    const onReactionAdded = (payload: Extract<DomainEvent, { type: 'reaction.added' }>['payload']) => {
      if (payload.channelId !== channel.id) return;
      setReactionsByMessage((prev) => {
        const next = new Map(prev);
        const byEmoji = new Map(next.get(payload.messageId) ?? []);
        const users = new Set(byEmoji.get(payload.emoji) ?? []);
        users.add(payload.userId);
        byEmoji.set(payload.emoji, users);
        next.set(payload.messageId, byEmoji);
        return next;
      });
    };

    const onReactionRemoved = (payload: Extract<DomainEvent, { type: 'reaction.removed' }>['payload']) => {
      if (payload.channelId !== channel.id) return;
      setReactionsByMessage((prev) => {
        const next = new Map(prev);
        const byEmoji = new Map(next.get(payload.messageId) ?? []);
        const users = new Set(byEmoji.get(payload.emoji) ?? []);
        users.delete(payload.userId);
        if (users.size === 0) {
          byEmoji.delete(payload.emoji);
        } else {
          byEmoji.set(payload.emoji, users);
        }
        next.set(payload.messageId, byEmoji);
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

  useEffect(() => {
    if (typingUsers.size === 0) return;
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

  useEffect(() => {
    const newest = messages[messages.length - 1];
    if (!newest) return;
    void markChannelReadApi(channel.id, newest.id).catch(() => undefined);
  }, [channel.id, messages]);

  const emitTypingIfNeeded = () => {
    if (!socket || !isConnected) return;
    const now = Date.now();
    if (now - lastTypingEmitRef.current >= TYPING_EMIT_THROTTLE_MS) {
      lastTypingEmitRef.current = now;
      socket.emit(SOCKET_EVENTS.TYPING_START, { channelId: channel.id });
    }
  };

  const handleLoadOlder = async () => {
    if (!nextCursor || isLoadingOlder) return;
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
      toast.error(err instanceof Error ? err.message : 'Failed to load older messages.');
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const existing = reactionsByMessage.get(messageId)?.get(emoji)?.has(currentUserId) ?? false;
    try {
      if (existing) {
        await removeReactionApi(messageId, emoji);
      } else {
        await addReactionApi(messageId, emoji);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update reaction.');
    }
  };

  const submitMessage = async () => {
    const parsed = SendMessageRequestSchema.safeParse({
      content: draft,
      replyToId: replyTarget?.id,
    });
    if (!parsed.success) return;

    setIsSending(true);
    try {
      const created = await sendMessageApi(channel.id, parsed.data);
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      setDraft('');
      setReplyTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitMessage();
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitMessage();
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    const allowed = ALLOWED_UPLOAD_CONTENT_TYPES as readonly string[];
    if (!allowed.includes(file.type)) {
      toast.error(`Unsupported file type (${file.type || 'unknown'}).`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error(`File exceeds maximum size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`);
      return;
    }

    setIsUploading(true);
    try {
      const contentType = file.type as (typeof ALLOWED_UPLOAD_CONTENT_TYPES)[number];
      const presign = await presignUploadApi({
        filename: file.name,
        contentType,
        sizeBytes: file.size,
        purpose: 'attachment',
        channelId: channel.id,
      });
      await uploadFileToPresignedUrl(presign.uploadUrl, file);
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
          next.set(created.id, [...(next.get(created.id) ?? []), attachment]);
          return next;
        });
      }
      setDraft('');
      toast.success(`Uploaded ${file.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload file.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleEditSubmit = async (event: FormEvent<HTMLFormElement>, messageId: string) => {
    event.preventDefault();
    const parsed = EditMessageRequestSchema.safeParse({ content: editDraft });
    if (!parsed.success) return;
    try {
      const updated = await editMessageApi(messageId, parsed.data);
      setMessages((prev) => prev.map((m) => (m.id === messageId ? updated : m)));
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to edit message.');
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      await deleteMessageApi(messageId);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete message.');
    }
  };

  const messagesById = new Map(messages.map((m) => [m.id, m]));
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
    <section className="flex min-w-0 flex-1 flex-col bg-bg">
      <div ref={scrollParentRef} className="flex-1 overflow-y-auto px-3 md:px-5 py-4">
        {error && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-[12px] border border-danger/40 bg-danger-soft px-4 py-2.5 text-sm text-danger">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={() => void fetchLatest(true)}>
              Retry
            </Button>
          </div>
        )}

        {nextCursor && !isLoading && (
          <div className="mb-4 flex justify-center">
            <Button
              variant="secondary"
              size="sm"
              loading={isLoadingOlder}
              onClick={() => void handleLoadOlder()}
            >
              {isLoadingOlder ? 'Loading…' : 'Load earlier messages'}
            </Button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-4 py-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-start gap-3">
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-6 w-6" />}
            title={`Welcome to #${channel.name}`}
            description="No messages yet. Say hello to start the conversation."
            className="my-12"
          />
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              position: 'relative',
              width: '100%',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const message = messages[virtualItem.index];
              if (!message) return null;

              const prev = virtualItem.index > 0 ? messages[virtualItem.index - 1] : undefined;
              const isCollapsed =
                Boolean(prev) &&
                !message.replyToId &&
                prev!.authorId === message.authorId &&
                new Date(message.createdAt).getTime() - new Date(prev!.createdAt).getTime() <
                  COLLAPSE_WINDOW_MS;

              const isOwn = message.authorId === currentUserId;
              const canDelete = isOwn || canDeleteAny;
              const isEditing = editingId === message.id;
              const repliedParent = message.replyToId ? messagesById.get(message.replyToId) : undefined;
              const reactionEntries = Array.from(reactionsByMessage.get(message.id)?.entries() ?? []);

              return (
                <div
                  key={message.id}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                >
                  <ContextMenu>
                    <ContextMenuTrigger asChild>
                      <article
                        className={cn(
                          'group relative flex w-full items-start gap-2.5 px-2 md:px-3 transition duration-150 ease-out',
                          isOwn ? 'flex-row-reverse' : 'flex-row',
                          density === 'compact'
                            ? 'py-0.5 text-[14px]'
                            : isCollapsed
                              ? 'py-0.5'
                              : 'pt-2.5 pb-1',
                        )}
                      >
                        {isCollapsed || density === 'compact' ? (
                          <div className="w-8 shrink-0" />
                        ) : (
                          <Avatar name={message.author.username} size="md" className="mt-0.5 shrink-0" />
                        )}

                        <div
                          className={cn(
                            'relative max-w-[82%] min-w-0 sm:max-w-[74%] lg:max-w-[68%]',
                            isOwn ? 'items-end' : 'items-start',
                          )}
                        >
                          {/* Curved reply preview chip */}
                          {repliedParent && (
                            <div
                              className={cn(
                                'mb-1 flex items-center gap-1.5 text-xs text-text-muted',
                                isOwn && 'justify-end',
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className="inline-block h-2.5 w-4 rounded-tl-[6px] border-l-2 border-t-2 border-border"
                              />
                              <span className="font-semibold text-text">
                                {repliedParent.author.username}
                              </span>
                              <span className="max-w-[200px] truncate">{repliedParent.content}</span>
                            </div>
                          )}

                          {(!isCollapsed || density === 'compact') && (
                            <div
                              className={cn(
                                'mb-1 flex flex-wrap items-baseline gap-2 px-1',
                                isOwn && 'justify-end',
                              )}
                            >
                              <span className="text-xs font-semibold text-text">
                                {isOwn ? 'You' : message.author.username}
                              </span>
                              {message.author.isBot && <Badge variant="teal">Bot</Badge>}
                              <time
                                dateTime={message.createdAt}
                                className="text-[11px] text-text-muted"
                              >
                                {new Date(message.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </time>
                              {message.editedAt && (
                                <span className="text-[11px] text-text-muted">(edited)</span>
                              )}
                            </div>
                          )}

                          {isEditing ? (
                            <form
                              onSubmit={(e) => void handleEditSubmit(e, message.id)}
                              className="mt-1 space-y-2 rounded-[16px] border border-accent bg-bg p-2.5"
                            >
                              <input
                                type="text"
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                autoFocus
                                className="w-full rounded-[10px] border border-accent bg-surface-1 px-3 py-1.5 text-[15px] text-text outline-none"
                              />
                              <div className="flex gap-2">
                                <Button type="submit" size="sm">
                                  Save
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setEditingId(null);
                                    setEditDraft('');
                                  }}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </form>
                          ) : (
                            <div
                              className={cn(
                                'rounded-[18px] border px-4 py-2.5 shadow-soft',
                                isOwn
                                  ? 'rounded-tr-[6px] border-bubble-self-border bg-bubble-self'
                                  : 'rounded-tl-[6px] border-border/70 bg-bubble-other',
                              )}
                            >
                              <p className="break-words text-text leading-relaxed">
                                {message.content}
                              </p>

                              {(attachmentsByMessage.get(message.id) ?? []).map((att) =>
                                att.contentType.startsWith('image/') ? (
                                  <a
                                    key={att.id}
                                    href={att.downloadUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-2 inline-block overflow-hidden rounded-[12px] border border-border"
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
                                    className="mt-2 inline-flex items-center gap-2 rounded-[10px] border border-border bg-surface-1 px-3 py-1.5 text-xs text-accent-2 hover:underline"
                                  >
                                    <span>{att.filename}</span>
                                    <span className="text-text-muted">
                                      ({Math.ceil(att.sizeBytes / 1024)} KB)
                                    </span>
                                  </a>
                                ),
                              )}

                              {reactionEntries.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {reactionEntries.map(([emoji, users]) => {
                                    const reacted = users.has(currentUserId);
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => void handleToggleReaction(message.id, emoji)}
                                        className={cn(
                                          'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition',
                                          reacted
                                            ? 'border-accent bg-accent-soft text-accent'
                                            : 'border-border bg-surface-1 text-text-muted hover:text-text',
                                        )}
                                      >
                                        <span>{emoji}</span>
                                        <span>{users.size}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Hover toolbar — Reply, Edit, Delete (no cluttered reaction prompts) */}
                        {!isEditing && (
                          <div className="absolute -top-3 right-3 hidden items-center gap-0.5 rounded-[10px] border border-border bg-surface-1 p-0.5 shadow-soft group-hover:flex">
                            <IconButton
                              size="sm"
                              label="Reply"
                              onClick={() => setReplyTarget(message)}
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </IconButton>
                            {isOwn && (
                              <IconButton
                                size="sm"
                                label="Edit message"
                                onClick={() => {
                                  setEditingId(message.id);
                                  setEditDraft(message.content);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </IconButton>
                            )}
                            {canDelete && (
                              <IconButton
                                size="sm"
                                danger
                                label="Delete message"
                                onClick={() => void handleDelete(message.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </IconButton>
                            )}
                          </div>
                        )}
                      </article>
                    </ContextMenuTrigger>

                    <ContextMenuContent>
                      <ContextMenuItem
                        onSelect={() => void handleToggleReaction(message.id, '👍')}
                      >
                        <SmilePlus className="h-4 w-4 text-text-muted" />
                        React 👍
                      </ContextMenuItem>
                      <ContextMenuItem onSelect={() => setReplyTarget(message)}>
                        <Reply className="h-4 w-4 text-text-muted" />
                        Reply
                      </ContextMenuItem>
                      <ContextMenuItem
                        onSelect={() =>
                          void createThreadApi(channel.id, {
                            parentMessageId: message.id,
                            name: message.content.slice(0, 40) || 'Thread',
                          })
                            .then(() => toast.success('Thread created'))
                            .catch((err: unknown) =>
                              toast.error(err instanceof Error ? err.message : 'Failed to start thread'),
                            )
                        }
                      >
                        <MessageSquare className="h-4 w-4 text-text-muted" />
                        Start thread
                      </ContextMenuItem>
                      {canDeleteAny && (
                        <ContextMenuItem
                          onSelect={() =>
                            void pinMessageApi(channel.id, message.id)
                              .then(() => toast.success('Message pinned'))
                              .catch((err: unknown) =>
                                toast.error(err instanceof Error ? err.message : 'Failed to pin'),
                              )
                          }
                        >
                          <Pin className="h-4 w-4 text-text-muted" />
                          Pin message
                        </ContextMenuItem>
                      )}
                      {isOwn && (
                        <ContextMenuItem
                          onSelect={() => {
                            setEditingId(message.id);
                            setEditDraft(message.content);
                          }}
                        >
                          <Pencil className="h-4 w-4 text-text-muted" />
                          Edit
                        </ContextMenuItem>
                      )}
                      {canDelete && (
                        <>
                          <ContextMenuSeparator />
                          <ContextMenuItem danger onSelect={() => void handleDelete(message.id)}>
                            <Trash2 className="h-4 w-4" />
                            Delete
                          </ContextMenuItem>
                        </>
                      )}
                    </ContextMenuContent>
                  </ContextMenu>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Auto-growing composer (no dead emoji picker button) */}
      <form onSubmit={handleFormSubmit} className="shrink-0 px-3 md:px-5 pb-3 pt-1">
        {replyTarget && (
          <div className="mb-1.5 flex items-center justify-between rounded-[10px] border border-border bg-surface-1 px-3 py-1.5 text-xs text-text-muted">
            <span className="truncate">
              Replying to <strong className="text-text">{replyTarget.author.username}</strong>:{' '}
              {replyTarget.content}
            </span>
            <IconButton size="sm" label="Cancel reply" onClick={() => setReplyTarget(null)}>
              <X className="h-3.5 w-3.5" />
            </IconButton>
          </div>
        )}

        <div className="flex items-end gap-2 rounded-[24px] border border-border bg-surface-2/90 px-3 py-2 shadow-pill focus-within:border-accent">
          <input
            ref={fileInputRef}
            type="file"
            accept={ALLOWED_UPLOAD_CONTENT_TYPES.join(',')}
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0])}
          />
          <IconButton
            size="sm"
            label="Upload attachment"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
          </IconButton>

          <button
            type="button"
            onClick={() => setShowGifPicker(true)}
            className="h-8 cursor-pointer rounded-full px-2.5 font-mono text-[11px] font-bold text-text-muted transition hover:bg-surface-hover hover:text-text"
          >
            GIF
          </button>

          <textarea
            ref={composerRef}
            rows={1}
            value={draft}
            onKeyDown={handleComposerKeyDown}
            onChange={(e) => {
              setDraft(e.target.value);
              if (e.target.value.trim().length > 0) emitTypingIfNeeded();
            }}
            placeholder={`Write to #${channel.name}…`}
            aria-label={`Message #${channel.name}`}
            className="max-h-40 flex-1 resize-none bg-transparent py-1 text-[15px] text-text placeholder:text-text-muted outline-none"
          />

          <Button
            type="submit"
            size="sm"
            aria-label="Send message"
            disabled={isSending || draft.trim().length === 0}
            className="h-9 rounded-full px-4 font-semibold shadow-soft disabled:opacity-70"
          >
            <SendHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>

        <p className="mt-1 h-4 px-1 text-[11px] text-text-muted" aria-live="polite">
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
