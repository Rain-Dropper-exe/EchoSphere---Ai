// client/src/components/workspace/WebhooksModal.tsx
// Admin/Owner modal to manage outgoing webhooks, inspect HMAC delivery attempts,
// and view BullMQ dead-letter failed jobs for the active server.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CreateWebhookRequestSchema,
  WEBHOOK_EVENT_TYPES,
  type FailedJobPublic,
  type WebhookDeliveryPublic,
  type WebhookEventType,
  type WebhookPublic,
} from '@echosphere/shared';
import {
  createWebhookApi,
  deleteWebhookApi,
  listDeadLetterJobsApi,
  listWebhookDeliveriesApi,
  listWebhooksApi,
} from '../../lib/v5Api';

interface WebhooksModalProps {
  serverId: string;
  serverName: string;
  onClose: () => void;
}

export default function WebhooksModal({ serverId, serverName, onClose }: WebhooksModalProps) {
  const [webhooks, setWebhooks] = useState<WebhookPublic[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryPublic[]>([]);
  const [selectedWebhookId, setSelectedWebhookId] = useState<string | null>(null);
  const [failedJobs, setFailedJobs] = useState<FailedJobPublic[]>([]);

  const [url, setUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventType[]>(['message.created']);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [hooks, deadLetter] = await Promise.all([
        listWebhooksApi(serverId),
        listDeadLetterJobsApi(serverId),
      ]);
      setWebhooks(hooks);
      setFailedJobs(deadLetter);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load webhooks.');
    }
  }, [serverId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleEvent = (eventType: WebhookEventType) => {
    setSelectedEvents((prev) =>
      prev.includes(eventType) ? prev.filter((e) => e !== eventType) : [...prev, eventType],
    );
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setCreatedSecret(null);

    const parsed = CreateWebhookRequestSchema.safeParse({ url, eventTypes: selectedEvents });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid webhook configuration.');
      return;
    }

    setIsCreating(true);
    try {
      const result = await createWebhookApi(serverId, parsed.data);
      setWebhooks((prev) => [result.webhook, ...prev]);
      setCreatedSecret(result.secret);
      setUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create webhook.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (webhookId: string) => {
    try {
      await deleteWebhookApi(serverId, webhookId);
      setWebhooks((prev) => prev.filter((w) => w.id !== webhookId));
      if (selectedWebhookId === webhookId) {
        setSelectedWebhookId(null);
        setDeliveries([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete webhook.');
    }
  };

  const handleViewDeliveries = async (webhookId: string) => {
    setSelectedWebhookId(webhookId);
    try {
      const list = await listWebhookDeliveriesApi(serverId, webhookId);
      setDeliveries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load deliveries.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="webhooks-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="webhooks-title" className="text-lg font-semibold text-[#f2f3f5]">
              Webhooks &amp; Queues — {serverName}
            </h2>
            <p className="mt-1 text-xs text-[#949ba4]">
              Outgoing deliveries are signed with HMAC-SHA256 and retried with exponential backoff.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-[#313338] px-3 py-1.5 text-xs font-medium text-[#dbdee1] hover:bg-[#404249]"
          >
            Close
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]"
          >
            {error}
          </div>
        )}

        {createdSecret && (
          <div className="mt-4 rounded-md border border-[#23a55a]/40 bg-[#23a55a]/10 p-3 text-xs text-[#a3f7c4]">
            <p className="font-semibold">Webhook secret (shown once — copy it now):</p>
            <code className="mt-1 block break-all rounded bg-[#1e1f22] px-2 py-1 font-mono text-[#f2f3f5]">
              {createdSecret}
            </code>
          </div>
        )}

        <form onSubmit={(e) => void handleCreate(e)} className="mt-4 space-y-3 rounded-lg bg-[#232428] p-4">
          <div>
            <label htmlFor="webhook-url" className="mb-1 block text-xs font-semibold uppercase text-[#b5bac1]">
              Target URL
            </label>
            <input
              id="webhook-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/webhook"
              className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase text-[#b5bac1]">Events</p>
            <div className="flex flex-wrap gap-1.5">
              {WEBHOOK_EVENT_TYPES.map((eventType) => {
                const active = selectedEvents.includes(eventType);
                return (
                  <button
                    key={eventType}
                    type="button"
                    onClick={() => toggleEvent(eventType)}
                    className={`cursor-pointer rounded px-2 py-1 font-mono text-[11px] transition ${
                      active
                        ? 'bg-[#5865f2] text-white'
                        : 'bg-[#313338] text-[#949ba4] hover:text-[#f2f3f5]'
                    }`}
                  >
                    {eventType}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={isCreating}
            className="cursor-pointer rounded-md bg-[#5865f2] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
          >
            {isCreating ? 'Adding…' : 'Add Webhook'}
          </button>
        </form>

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#949ba4]">
            Configured Webhooks ({webhooks.length})
          </h3>
          {webhooks.length === 0 ? (
            <p className="text-xs text-[#949ba4]">No webhooks configured yet.</p>
          ) : (
            <div className="space-y-2">
              {webhooks.map((hook) => (
                <div
                  key={hook.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#3f4147] bg-[#232428] px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs text-[#f2f3f5]">{hook.url}</p>
                    <p className="mt-0.5 text-[11px] text-[#949ba4]">
                      {hook.eventTypes.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleViewDeliveries(hook.id)}
                      className="cursor-pointer rounded bg-[#313338] px-2.5 py-1 text-xs text-[#dbdee1] hover:bg-[#404249]"
                    >
                      Deliveries
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(hook.id)}
                      className="cursor-pointer rounded bg-[#da373c]/20 px-2.5 py-1 text-xs text-[#f27477] hover:bg-[#da373c] hover:text-white"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {selectedWebhookId && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#949ba4]">
              Recent Deliveries
            </h3>
            {deliveries.length === 0 ? (
              <p className="text-xs text-[#949ba4]">No delivery attempts recorded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#232428] px-3 py-1.5 text-xs"
                  >
                    <span className="font-mono text-[#dbdee1]">
                      {d.eventType} (attempt #{d.attempt})
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        d.success
                          ? 'bg-[#23a55a]/20 text-[#23a55a]'
                          : 'bg-[#da373c]/20 text-[#f27477]'
                      }`}
                    >
                      {d.statusCode ?? 'ERR'} {d.success ? 'OK' : 'FAIL'}
                    </span>
                    <span className="text-[11px] text-[#949ba4]">
                      {new Date(d.deliveredAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#949ba4]">
            Dead-Letter Failed Jobs ({failedJobs.length})
          </h3>
          {failedJobs.length === 0 ? (
            <p className="text-xs text-[#949ba4]">No failed jobs in the dead-letter queue.</p>
          ) : (
            <div className="space-y-1.5">
              {failedJobs.map((job) => (
                <div
                  key={`${job.queue}-${job.id}`}
                  className="rounded border border-[#da373c]/30 bg-[#da373c]/10 px-3 py-2 text-xs"
                >
                  <div className="flex justify-between gap-2 font-mono text-[#f2f3f5]">
                    <span>
                      [{job.queue}] {job.name}
                    </span>
                    <span>attempts: {job.attemptsMade}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#f27477]">{job.failedReason}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
