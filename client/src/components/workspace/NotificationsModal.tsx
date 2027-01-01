// client/src/components/workspace/NotificationsModal.tsx
// Displays mention/@everyone notifications created by the BullMQ worker.
// Supports marking individual notifications or all notifications as read, and jumping to the channel.

import type { NotificationPublic } from '@echosphere/shared';

interface NotificationsModalProps {
  notifications: NotificationPublic[];
  unreadCount: number;
  error: string | null;
  onClose: () => void;
  onMarkRead: (notificationId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onJumpToChannel: (serverId: string, channelId: string) => void;
}

export default function NotificationsModal({
  notifications,
  unreadCount,
  error,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onJumpToChannel,
}: NotificationsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 id="notifications-title" className="text-lg font-semibold text-[#f2f3f5]">
              Notifications
            </h2>
            <p className="text-xs text-[#949ba4]">
              {unreadCount} unread mention{unreadCount === 1 ? '' : 's'}
            </p>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkAllRead()}
              className="cursor-pointer rounded bg-[#313338] px-3 py-1.5 text-xs font-medium text-[#dbdee1] hover:bg-[#404249]"
            >
              Mark all read
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#949ba4]">
              No notifications yet. Mentions (@username and @everyone) appear here.
            </p>
          ) : (
            notifications.map((item) => {
              const isUnread = item.readAt === null;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (isUnread) {
                      void onMarkRead(item.id);
                    }
                    onJumpToChannel(item.serverId, item.channelId);
                    onClose();
                  }}
                  className={`block w-full cursor-pointer rounded-md border px-3 py-2.5 text-left transition ${
                    isUnread
                      ? 'border-[#5865f2]/60 bg-[#313338] hover:bg-[#3a3c42]'
                      : 'border-[#3f4147] bg-[#232428] opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#5865f2]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#a3abff]">
                      {item.type === 'everyone' ? '@everyone' : '@mention'}
                    </span>
                    <span className="text-[11px] text-[#949ba4]">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-sm text-[#dbdee1]">{item.excerpt}</p>
                </button>
              );
            })
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-[#313338] px-4 py-2 text-sm font-medium text-[#dbdee1] hover:bg-[#404249]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
