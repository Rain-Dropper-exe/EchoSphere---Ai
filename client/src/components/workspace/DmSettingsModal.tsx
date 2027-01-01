// client/src/components/workspace/DmSettingsModal.tsx
// Modal for managing a DM or Group DM: mute/hide, rename, add/remove members (max 10),
// transfer ownership, or leave the conversation.

import { BellOff, Crown, EyeOff, LogOut, UserPlus, UserX } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { GROUP_DM_MAX_MEMBERS, type DmChannelPublic } from '@echosphere/shared';
import {
  addDmMemberApi,
  removeDmMemberApi,
  transferDmOwnerApi,
  updateDmSettingsApi,
} from '../../lib/p3Api';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  toast,
} from '../../ui';

interface DmSettingsModalProps {
  dm: DmChannelPublic;
  currentUserId: string;
  onClose: () => void;
  onUpdated: () => void;
  onHiddenOrLeft: () => void;
}

export default function DmSettingsModal({
  dm,
  currentUserId,
  onClose,
  onUpdated,
  onHiddenOrLeft,
}: DmSettingsModalProps) {
  const isGroup = dm.type === 'GROUP_DM';
  const [name, setName] = useState(dm.name);
  const [memberUserId, setMemberUserId] = useState('');
  const [busy, setBusy] = useState(false);

  const handleRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await updateDmSettingsApi(dm.id, { name: name.trim() });
      toast.success('Conversation renamed');
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename conversation.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMute = async (muted: boolean) => {
    try {
      await updateDmSettingsApi(dm.id, { muted });
      toast.success(muted ? 'Conversation muted' : 'Conversation unmuted');
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update mute setting.');
    }
  };

  const handleHide = async () => {
    try {
      await updateDmSettingsApi(dm.id, { hidden: true });
      toast.success('Conversation hidden');
      onHiddenOrLeft();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to hide conversation.');
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!memberUserId.trim()) return;
    try {
      await addDmMemberApi(dm.id, { userId: memberUserId.trim() });
      setMemberUserId('');
      toast.success('Member added');
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add member.');
    }
  };

  const handleRemoveMember = async (userId: string) => {
    try {
      await removeDmMemberApi(dm.id, userId);
      if (userId === currentUserId) {
        onHiddenOrLeft();
        onClose();
      } else {
        toast.success('Member removed');
        onUpdated();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove member.');
    }
  };

  const handleTransferOwner = async (newOwnerId: string) => {
    try {
      await transferDmOwnerApi(dm.id, { newOwnerId });
      toast.success('Ownership transferred');
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not transfer ownership.');
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{dm.name}</DialogTitle>
        <DialogDescription>
          {isGroup
            ? `Group direct message (${dm.participants.length}/${GROUP_DM_MAX_MEMBERS} people)`
            : 'Direct message settings'}
        </DialogDescription>

        <div className="mt-5 space-y-5">
          {isGroup && (
            <form onSubmit={(e) => void handleRename(e)} className="flex gap-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Group name"
                maxLength={64}
              />
              <Button type="submit" size="sm" disabled={busy}>
                Rename
              </Button>
            </form>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => void handleToggleMute(true)}>
              <BellOff className="h-3.5 w-3.5" /> Mute
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleToggleMute(false)}>
              Unmute
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleHide()}>
              <EyeOff className="h-3.5 w-3.5" /> Hide from list
            </Button>
          </div>

          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              Participants ({dm.participants.length})
            </p>
            <ul className="space-y-1.5">
              {dm.participants.map((p) => {
                const isSelf = p.userId === currentUserId;
                return (
                  <li
                    key={p.userId}
                    className="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-bg px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={p.username} size="sm" />
                      <span className="truncate text-sm font-medium text-text">{p.username}</span>
                      {p.isBot && <Badge variant="teal">Bot</Badge>}
                    </div>
                    {isGroup && !isSelf && (
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => void handleTransferOwner(p.userId)}
                        >
                          <Crown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => void handleRemoveMember(p.userId)}
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {isGroup && dm.participants.length < GROUP_DM_MAX_MEMBERS && (
            <form onSubmit={(e) => void handleAddMember(e)} className="flex gap-2">
              <Input
                value={memberUserId}
                onChange={(e) => setMemberUserId(e.target.value)}
                placeholder="User ID to add…"
              />
              <Button type="submit" size="sm">
                <UserPlus className="h-3.5 w-3.5" /> Add
              </Button>
            </form>
          )}

          {isGroup && (
            <div className="border-t border-border pt-3">
              <Button
                variant="danger"
                size="sm"
                onClick={() => void handleRemoveMember(currentUserId)}
              >
                <LogOut className="h-3.5 w-3.5" /> Leave group
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
