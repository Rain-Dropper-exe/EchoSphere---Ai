// client/src/components/workspace/CreateServerModal.tsx
// EchoSphere modal dialog for creating a new Space, validated against CreateServerRequestSchema.

import { Compass } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CreateServerRequestSchema, TERMS } from '@echosphere/shared';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input } from '../../ui';

interface CreateServerModalProps {
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}

export default function CreateServerModal({ onClose, onCreate }: CreateServerModalProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const parsed = CreateServerRequestSchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? `Invalid ${TERMS.server.toLowerCase()} name.`);
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreate(parsed.data.name);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to create ${TERMS.server.toLowerCase()}.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <DialogTitle>Create a {TERMS.server}</DialogTitle>
            <DialogDescription>
              A default <code className="font-mono text-text">#general</code> {TERMS.channel.toLowerCase()} is created automatically.
            </DialogDescription>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="space-name-input"
              className="block text-xs font-semibold uppercase tracking-wider text-text-muted"
            >
              {TERMS.server} Name
            </label>
            <Input
              id="space-name-input"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Studio Alpha"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[10px] border border-danger/40 bg-danger-soft px-3 py-2 text-xs text-danger"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || !name.trim()}>
              {isSubmitting ? 'Creating…' : `Create ${TERMS.server}`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
