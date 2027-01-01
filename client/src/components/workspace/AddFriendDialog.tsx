// client/src/components/workspace/AddFriendDialog.tsx
// High-visibility quick "Add Friend" modal accessible from the solid Teal header button anywhere
// in EchoSphere, so users never lose their place in a Space or have to hunt for a hidden tab.

import { UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { sendFriendRequestApi } from '../../lib/v6Api';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input, toast } from '../../ui';

interface AddFriendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSent?: () => void;
}

export default function AddFriendDialog({ open, onOpenChange, onSent }: AddFriendDialogProps) {
  const [username, setUsername] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await sendFriendRequestApi(trimmed);
      toast.success(`Friend request sent to ${trimmed}`);
      setUsername('');
      onSent?.();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send friend request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-2-soft text-accent-2">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle>Add a Friend</DialogTitle>
            <DialogDescription>Connect directly by their exact EchoSphere username.</DialogDescription>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3">
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. alex_studio"
            autoFocus
            required
          />
          {error && (
            <p className="rounded-[10px] bg-danger-soft px-3 py-2 text-xs text-danger">{error}</p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" disabled={submitting || !username.trim()}>
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Sending…' : 'Send Friend Request'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
