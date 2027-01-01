// client/src/components/workspace/SpaceSettingsModal.tsx
// Tabbed Space settings overlay: Overview, Rooms (safe rename/delete with confirmation),
// Invites, Integrations (Webhooks/Dead-Letter for admins), and Appearance (Ink/Paper + Density).

import {
  hasPermission,
  RenameChannelRequestSchema,
  TERMS,
  type ChannelPublic,
  type ServerSummary,
} from '@echosphere/shared';
import { Hash, Pencil, Trash2, Volume2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useThemeStore, type DensityPreference, type ThemePreference } from '../../stores/themeStore';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  IconButton,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from '../../ui';
import InviteModal from './InviteModal';
import SpaceAdminPanel from './SpaceAdminPanel';
import WebhooksModal from './WebhooksModal';

interface SpaceSettingsModalProps {
  space: ServerSummary;
  rooms: ChannelPublic[];
  initialTab?: string;
  onClose: () => void;
  onRenameRoom: (roomId: string, name: string) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onLeaveSpace: () => Promise<void>;
  onDeleteSpace: () => Promise<void>;
}

export default function SpaceSettingsModal({
  space,
  rooms,
  initialTab = 'overview',
  onClose,
  onRenameRoom,
  onDeleteRoom,
  onLeaveSpace,
  onDeleteSpace,
}: SpaceSettingsModalProps) {
  const canManageRooms = hasPermission(space.role, 'channel:manage');
  const canManageInvites = hasPermission(space.role, 'invite:manage');
  const canManageIntegrations = hasPermission(space.role, 'bot:manage');
  const canDelete = hasPermission(space.role, 'server:delete');

  const theme = useThemeStore((s) => s.theme);
  const density = useThemeStore((s) => s.density);
  const setTheme = useThemeStore((s) => s.setTheme);
  const setDensity = useThemeStore((s) => s.setDensity);

  const [showInvitesSub, setShowInvitesSub] = useState(false);
  const [showWebhooksSub, setShowWebhooksSub] = useState(false);

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editRoomName, setEditRoomName] = useState('');
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<ChannelPublic | null>(null);

  const handleRenameSubmit = async (e: FormEvent<HTMLFormElement>, roomId: string) => {
    e.preventDefault();
    const parsed = RenameChannelRequestSchema.safeParse({ name: editRoomName });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? 'Invalid room name.');
      return;
    }
    try {
      await onRenameRoom(roomId, parsed.data.name);
      setEditingRoomId(null);
      setEditRoomName('');
      toast.success('Room renamed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename room.');
    }
  };

  const handleConfirmDeleteRoom = async () => {
    if (!confirmDeleteRoom) return;
    try {
      await onDeleteRoom(confirmDeleteRoom.id);
      toast.success(`Deleted ${confirmDeleteRoom.name}`);
      setConfirmDeleteRoom(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete room.');
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-2xl">
          <DialogTitle>{space.name} — Settings</DialogTitle>
          <DialogDescription>
            Manage rooms safely, invites, integrations, and your personal display preferences.
          </DialogDescription>

          <Tabs defaultValue={initialTab} className="mt-5">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              {canManageRooms && <TabsTrigger value="rooms">{TERMS.channels}</TabsTrigger>}
              {canManageInvites && <TabsTrigger value="invites">Invites</TabsTrigger>}
              {canManageIntegrations && <TabsTrigger value="integrations">Integrations</TabsTrigger>}
              {canManageRooms && <TabsTrigger value="roles">Roles &amp; Log</TabsTrigger>}
              <TabsTrigger value="appearance">Appearance</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-4 space-y-4">
              <div className="rounded-[12px] border border-border bg-bg p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-text-muted">{TERMS.server} name</p>
                    <p className="mt-0.5 font-display text-lg font-semibold text-text">{space.name}</p>
                  </div>
                  <Badge variant="accent">{space.role}</Badge>
                </div>
                <p className="mt-3 font-mono text-xs text-text-muted">ID: {space.id}</p>
              </div>

              {space.role !== 'OWNER' && (
                <div className="rounded-[12px] border border-danger/30 bg-bg p-4">
                  <p className="text-sm font-semibold text-text">Leave {TERMS.server}</p>
                  <p className="mt-1 text-xs text-text-muted">
                    You will lose access to this {TERMS.server.toLowerCase()} until invited again.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    className="mt-3"
                    onClick={() => void onLeaveSpace().then(onClose)}
                  >
                    Leave {TERMS.server}
                  </Button>
                </div>
              )}

              {canDelete && (
                <div className="rounded-[12px] border border-danger/40 bg-danger-soft p-4">
                  <p className="text-sm font-semibold text-danger">Danger zone</p>
                  <p className="mt-1 text-xs text-text-muted">
                    Deleting this {TERMS.server.toLowerCase()} permanently removes its rooms and messages.
                  </p>
                  <Button
                    variant="danger"
                    size="sm"
                    className="mt-3"
                    onClick={() => void onDeleteSpace().then(onClose)}
                  >
                    Delete {TERMS.server}
                  </Button>
                </div>
              )}
            </TabsContent>

            {canManageRooms && (
              <TabsContent value="rooms" className="mt-4 space-y-2.5">
                <p className="text-xs text-text-muted">
                  Tapping a room pill in the top bar only opens or joins it. Rename or safely delete rooms here.
                </p>
                <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {rooms.map((room) => (
                    <li
                      key={room.id}
                      className="flex items-center justify-between gap-2 rounded-[12px] border border-border bg-bg px-3.5 py-2.5"
                    >
                      {editingRoomId === room.id ? (
                        <form
                          onSubmit={(e) => void handleRenameSubmit(e, room.id)}
                          className="flex flex-1 items-center gap-2"
                        >
                          <Input
                            value={editRoomName}
                            onChange={(e) => setEditRoomName(e.target.value)}
                            autoFocus
                            className="h-8 text-xs"
                          />
                          <Button type="submit" size="sm" className="h-8 px-3 text-xs">
                            Save
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 px-2 text-xs"
                            onClick={() => setEditingRoomId(null)}
                          >
                            Cancel
                          </Button>
                        </form>
                      ) : (
                        <>
                          <div className="flex min-w-0 items-center gap-2.5">
                            {room.type === 'VOICE' ? (
                              <Volume2 className="h-4 w-4 shrink-0 text-success" />
                            ) : (
                              <Hash className="h-4 w-4 shrink-0 text-accent" />
                            )}
                            <span className="truncate text-sm font-medium text-text">{room.name}</span>
                            <Badge variant={room.type === 'VOICE' ? 'success' : 'default'}>
                              {room.type === 'VOICE' ? 'Voice' : 'Chat'}
                            </Badge>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <IconButton
                              size="sm"
                              label={`Rename ${room.name}`}
                              onClick={() => {
                                setEditingRoomId(room.id);
                                setEditRoomName(room.name);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </IconButton>
                            <IconButton
                              size="sm"
                              danger
                              label={`Delete ${room.name}`}
                              onClick={() => setConfirmDeleteRoom(room)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </IconButton>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </TabsContent>
            )}

            {canManageInvites && (
              <TabsContent value="invites" className="mt-4">
                <div className="rounded-[12px] border border-border bg-bg p-4">
                  <p className="text-sm text-text-muted">
                    Create, copy, or revoke invite links for this {TERMS.server.toLowerCase()}.
                  </p>
                  <Button size="sm" className="mt-3" onClick={() => setShowInvitesSub(true)}>
                    Manage Invites
                  </Button>
                </div>
              </TabsContent>
            )}

            {canManageIntegrations && (
              <TabsContent value="integrations" className="mt-4">
                <div className="rounded-[12px] border border-border bg-bg p-4">
                  <p className="text-sm font-semibold text-text">Webhooks &amp; Queue Health</p>
                  <p className="mt-1 text-xs text-text-muted">
                    Configure outgoing HMAC-SHA256 webhooks, inspect delivery attempts, and view dead-letter jobs.
                  </p>
                  <Button size="sm" className="mt-3" onClick={() => setShowWebhooksSub(true)}>
                    Open Webhooks Manager
                  </Button>
                </div>
              </TabsContent>
            )}

            {canManageRooms && (
              <TabsContent value="roles" className="mt-4">
                <SpaceAdminPanel serverId={space.id} />
              </TabsContent>
            )}

            <TabsContent value="appearance" className="mt-4 space-y-4">
              <div className="rounded-[12px] border border-border bg-bg p-4 space-y-3">
                <p className="text-sm font-semibold text-text">Theme</p>
                <div className="flex flex-wrap gap-2">
                  {(['system', 'ink', 'paper'] as ThemePreference[]).map((opt) => (
                    <Button
                      key={opt}
                      size="sm"
                      variant={theme === opt ? 'primary' : 'secondary'}
                      onClick={() => setTheme(opt)}
                      className="capitalize"
                    >
                      {opt}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="rounded-[12px] border border-border bg-bg p-4 space-y-3">
                <p className="text-sm font-semibold text-text">Message density</p>
                <div className="flex flex-wrap gap-2">
                  {(['cozy', 'compact'] as DensityPreference[]).map((opt) => (
                    <Button
                      key={opt}
                      size="sm"
                      variant={density === opt ? 'primary' : 'secondary'}
                      onClick={() => setDensity(opt)}
                      className="capitalize"
                    >
                      {opt}
                    </Button>
                  ))}
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Safe confirmation modal for deleting a Chat or Voice room */}
      <Dialog
        open={confirmDeleteRoom !== null}
        onOpenChange={(open) => !open && setConfirmDeleteRoom(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogTitle>Delete {confirmDeleteRoom?.type === 'VOICE' ? 'voice' : 'chat'} room?</DialogTitle>
          <DialogDescription>
            Are you sure you want to permanently delete{' '}
            <strong className="text-text">{confirmDeleteRoom?.name}</strong>? This action cannot be undone.
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDeleteRoom(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void handleConfirmDeleteRoom()}>
              Delete room
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {showInvitesSub && (
        <InviteModal
          serverId={space.id}
          serverName={space.name}
          onClose={() => setShowInvitesSub(false)}
        />
      )}

      {showWebhooksSub && (
        <WebhooksModal
          serverId={space.id}
          serverName={space.name}
          onClose={() => setShowWebhooksSub(false)}
        />
      )}
    </>
  );
}
