// client/src/components/workspace/PinsThreadsModal.tsx
// Room overlay for P5 Pinned messages and Threads (list, unpin, archive, follow).

import { Archive, Bell, MessageSquare, Pin, PinOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { PinnedMessagePublic, ThreadPublic } from '@echosphere/shared';
import {
  archiveThreadApi,
  followThreadApi,
  listPinsApi,
  listThreadsApi,
  unpinMessageApi,
} from '../../lib/p5Api';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '../../ui';

interface PinsThreadsModalProps {
  channelId: string;
  channelName: string;
  canManagePins: boolean;
  onClose: () => void;
}

export default function PinsThreadsModal({
  channelId,
  channelName,
  canManagePins,
  onClose,
}: PinsThreadsModalProps) {
  const [pins, setPins] = useState<PinnedMessagePublic[]>([]);
  const [threads, setThreads] = useState<ThreadPublic[]>([]);

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([listPinsApi(channelId), listThreadsApi(channelId)]);
      setPins(p);
      setThreads(t);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load pins and threads.');
    }
  }, [channelId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogTitle>#{channelName} — Pins &amp; Threads</DialogTitle>
        <DialogDescription>
          Important pinned messages and focused side threads in this room.
        </DialogDescription>

        <Tabs defaultValue="pins" className="mt-4">
          <TabsList>
            <TabsTrigger value="pins">
              <Pin className="mr-1.5 h-3.5 w-3.5" /> Pins ({pins.length})
            </TabsTrigger>
            <TabsTrigger value="threads">
              <MessageSquare className="mr-1.5 h-3.5 w-3.5" /> Threads ({threads.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pins" className="mt-4 max-h-80 space-y-2 overflow-y-auto">
            {pins.length === 0 ? (
              <EmptyState
                icon={<Pin className="h-5 w-5" />}
                title="No pinned messages"
                description="Right-click any message to pin it for everyone in this room."
              />
            ) : (
              pins.map((pin) => (
                <div
                  key={pin.id}
                  className="rounded-[12px] border border-border bg-bg p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-text">{pin.authorUsername}</span>
                    {canManagePins && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() =>
                          void unpinMessageApi(channelId, pin.id)
                            .then(() => toast.success('Unpinned'))
                            .then(load)
                        }
                      >
                        <PinOff className="h-3.5 w-3.5" /> Unpin
                      </Button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-text">{pin.content}</p>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="threads" className="mt-4 max-h-80 space-y-2 overflow-y-auto">
            {threads.length === 0 ? (
              <EmptyState
                icon={<MessageSquare className="h-5 w-5" />}
                title="No threads yet"
                description="Right-click any message to start a side thread."
              />
            ) : (
              threads.map((thread) => (
                <div
                  key={thread.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border bg-bg p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-text">{thread.name}</p>
                    <p className="text-[11px] text-text-muted">
                      Created {new Date(thread.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {thread.archivedAt ? (
                      <Badge variant="outline">Archived</Badge>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            void followThreadApi(thread.id)
                              .then(() => toast.success('Following thread'))
                              .catch((err: unknown) =>
                                toast.error(err instanceof Error ? err.message : 'Failed'),
                              )
                          }
                        >
                          <Bell className="h-3 w-3" /> Follow
                        </Button>
                        {canManagePins && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              void archiveThreadApi(thread.id)
                                .then(() => toast.success('Thread archived'))
                                .then(load)
                            }
                          >
                            <Archive className="h-3 w-3" /> Archive
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
