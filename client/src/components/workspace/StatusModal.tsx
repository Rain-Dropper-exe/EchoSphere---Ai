// client/src/components/workspace/StatusModal.tsx
// Modal for setting or clearing the user's custom status text and activity ("Playing", "Watching", etc.).

import { useState, type FormEvent } from 'react';
import {
  UpdateStatusRequestSchema,
  type ActivityType,
  type UserStatusResponse,
} from '@echosphere/shared';
import { updateMyStatusApi } from '../../lib/v7Api';

interface StatusModalProps {
  initialStatus: UserStatusResponse | null;
  onClose: () => void;
  onSaved: (status: UserStatusResponse) => void;
}

const ACTIVITY_OPTIONS: Array<{ value: ActivityType | ''; label: string }> = [
  { value: '', label: 'None' },
  { value: 'PLAYING', label: 'Playing' },
  { value: 'WATCHING', label: 'Watching' },
  { value: 'LISTENING', label: 'Listening to' },
  { value: 'CUSTOM', label: 'Custom' },
];

export default function StatusModal({ initialStatus, onClose, onSaved }: StatusModalProps) {
  const [statusText, setStatusText] = useState(initialStatus?.statusText ?? '');
  const [activityType, setActivityType] = useState<ActivityType | ''>(
    initialStatus?.activityType ?? '',
  );
  const [activityText, setActivityText] = useState(initialStatus?.activityText ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const parsed = UpdateStatusRequestSchema.safeParse({
      statusText: statusText.trim() || null,
      activityType: activityType || null,
      activityText: activityText.trim() || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid status.');
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateMyStatusApi(parsed.data);
      onSaved(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <h2 id="status-modal-title" className="text-lg font-semibold text-[#f2f3f5]">
          Set Custom Status
        </h2>
        <p className="mt-1 text-xs text-[#949ba4]">
          Share what you are up to with your servers.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          <div>
            <label
              htmlFor="status-text"
              className="mb-1 block text-xs font-semibold uppercase text-[#b5bac1]"
            >
              Custom Status
            </label>
            <input
              id="status-text"
              type="text"
              maxLength={80}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Working on V7…"
              className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="activity-type"
                className="mb-1 block text-xs font-semibold uppercase text-[#b5bac1]"
              >
                Activity Type
              </label>
              <select
                id="activity-type"
                value={activityType}
                onChange={(e) => setActivityType(e.target.value as ActivityType | '')}
                className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
              >
                {ACTIVITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="activity-text"
                className="mb-1 block text-xs font-semibold uppercase text-[#b5bac1]"
              >
                Activity Text
              </label>
              <input
                id="activity-text"
                type="text"
                maxLength={80}
                value={activityText}
                onChange={(e) => setActivityText(e.target.value)}
                placeholder="TypeScript"
                className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md px-3 py-2 text-sm text-[#dbdee1] hover:underline"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="cursor-pointer rounded-md bg-[#5865f2] px-4 py-2 text-sm font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
            >
              {isSaving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
