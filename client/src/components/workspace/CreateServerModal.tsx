// client/src/components/workspace/CreateServerModal.tsx
// Modal dialog for creating a new server, validated against CreateServerRequestSchema.

import { useState, type FormEvent } from 'react';
import { CreateServerRequestSchema } from '@echosphere/shared';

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
      setError(parsed.error.issues[0]?.message ?? 'Invalid server name.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreate(parsed.data.name);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create server.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-server-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <h2 id="create-server-title" className="text-lg font-semibold text-[#f2f3f5]">
          Create a Server
        </h2>
        <p className="mt-1 text-sm text-[#949ba4]">
          Give your new server a name. A default <code className="text-[#dbdee1]">#general</code>{' '}
          channel will be created automatically.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-sm text-[#f27477]"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="server-name-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
            >
              Server Name
            </label>
            <input
              id="server-name-input"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Study Group"
              className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md px-4 py-2 text-sm font-medium text-[#dbdee1] hover:underline"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="cursor-pointer rounded-md bg-[#5865f2] px-4 py-2 text-sm font-medium text-white hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
