// client/src/pages/StatusPage.tsx
// System health monitor preserved from V1 at /status.
// Fetches GET /health and GET /ready, validates both responses at runtime with @echosphere/shared Zod schemas,
// and displays server liveness, dependency readiness (Postgres & Redis), uptime, and any errors.

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  APP_NAME,
  HealthResponseSchema,
  ReadyResponseSchema,
  type HealthResponse,
  type ReadyResponse,
  type ServiceCheckStatus,
} from '@echosphere/shared';
import { API_BASE_URL } from '../lib/api';

function formatUptime(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold tracking-wide uppercase ${
        ok ? 'bg-[#23a55a]/15 text-[#23a55a]' : 'bg-[#da373c]/15 text-[#f27477]'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${ok ? 'bg-[#23a55a]' : 'bg-[#da373c]'}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function CheckCard({ name, status }: { name: string; status: ServiceCheckStatus | undefined }) {
  const isOk = status === 'ok';
  const label = status ? (isOk ? 'Connected' : 'Error') : 'Unknown';

  return (
    <div className="flex items-center justify-between rounded-lg border border-[#3f4147] bg-[#313338] px-4 py-3">
      <div>
        <p className="text-sm font-medium text-[#f2f3f5]">{name}</p>
        <p className="text-xs text-[#949ba4]">Readiness dependency check</p>
      </div>
      <StatusBadge ok={isOk} label={label} />
    </div>
  );
}

export default function StatusPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [readyError, setReadyError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    setIsLoading(true);
    setHealthError(null);
    setReadyError(null);

    const [healthResult, readyResult] = await Promise.allSettled([
      fetch(`${API_BASE_URL}/health`, { cache: 'no-store' }),
      fetch(`${API_BASE_URL}/ready`, { cache: 'no-store' }),
    ]);

    if (healthResult.status === 'fulfilled') {
      const response = healthResult.value;
      try {
        const json: unknown = await response.json();
        const parsed = HealthResponseSchema.safeParse(json);

        if (!response.ok) {
          setHealth(null);
          setHealthError(`HTTP ${response.status}: Failed to fetch /health`);
        } else if (!parsed.success) {
          setHealth(null);
          setHealthError(`Invalid /health response shape: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`);
        } else {
          setHealth(parsed.data);
        }
      } catch {
        setHealth(null);
        setHealthError(`HTTP ${response.status}: Could not parse JSON from /health`);
      }
    } else {
      setHealth(null);
      setHealthError(
        healthResult.reason instanceof Error
          ? `Network error contacting /health: ${healthResult.reason.message}`
          : 'Network error contacting /health',
      );
    }

    if (readyResult.status === 'fulfilled') {
      const response = readyResult.value;
      try {
        const json: unknown = await response.json();
        const parsed = ReadyResponseSchema.safeParse(json);

        if (!parsed.success) {
          setReady(null);
          setReadyError(
            `HTTP ${response.status}: Invalid /ready response shape (${parsed.error.issues[0]?.message ?? 'schema mismatch'})`,
          );
        } else {
          setReady(parsed.data);
        }
      } catch {
        setReady(null);
        setReadyError(`HTTP ${response.status}: Could not parse JSON from /ready`);
      }
    } else {
      setReady(null);
      setReadyError(
        readyResult.reason instanceof Error
          ? `Network error contacting /ready: ${readyResult.reason.message}`
          : 'Network error contacting /ready',
      );
    }

    setLastCheckedAt(new Date().toISOString());
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const allSystemsOperational = health?.status === 'ok' && ready?.status === 'ok';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e1f22] px-4 py-12 text-[#f2f3f5]">
      <div className="w-full max-w-xl rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#3f4147] pb-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5865f2] text-sm font-bold text-white shadow"
              aria-hidden="true"
            >
              DC
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight text-[#f2f3f5]">
                {APP_NAME} — System Status
              </h1>
              <p className="text-xs text-[#949ba4]">
                Live API &amp; Dependency Probes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchStatus()}
            disabled={isLoading}
            className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-[#5865f2] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoading ? 'Checking…' : 'Refresh'}
          </button>
        </header>

        <section className="mt-5 space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-[#3f4147] bg-[#313338] px-4 py-3">
            <div>
              <p className="text-sm font-medium text-[#f2f3f5]">Overall Status</p>
              <p className="text-xs text-[#949ba4]">
                {isLoading && !health && !ready
                  ? 'Running initial health checks…'
                  : allSystemsOperational
                    ? 'API, PostgreSQL, and Redis are healthy.'
                    : 'One or more services reported an issue.'}
              </p>
            </div>
            <StatusBadge
              ok={allSystemsOperational}
              label={
                isLoading && !health && !ready
                  ? 'Checking'
                  : allSystemsOperational
                    ? 'Operational'
                    : 'Degraded'
              }
            />
          </div>

          <div className="rounded-lg border border-[#3f4147] bg-[#232428] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#949ba4]">
                API Liveness (<code className="text-[#dbdee1]">/health</code>)
              </h2>
              <StatusBadge ok={health?.status === 'ok'} label={health ? health.status : 'Error'} />
            </div>

            {healthError ? (
              <p className="rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]">
                {healthError}
              </p>
            ) : health ? (
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-md bg-[#313338] p-3">
                  <dt className="text-xs text-[#949ba4]">Service</dt>
                  <dd className="mt-1 font-mono text-sm text-[#f2f3f5]">{health.service}</dd>
                </div>
                <div className="rounded-md bg-[#313338] p-3">
                  <dt className="text-xs text-[#949ba4]">Uptime</dt>
                  <dd className="mt-1 font-mono text-sm text-[#f2f3f5]">
                    {formatUptime(health.uptimeSeconds)}
                  </dd>
                </div>
                <div className="col-span-2 rounded-md bg-[#313338] p-3 sm:col-span-1">
                  <dt className="text-xs text-[#949ba4]">Server Time</dt>
                  <dd
                    className="mt-1 font-mono text-xs text-[#f2f3f5]"
                    title={health.timestamp}
                  >
                    {new Date(health.timestamp).toLocaleTimeString()}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-[#949ba4]">Waiting for /health response…</p>
            )}
          </div>

          <div className="rounded-lg border border-[#3f4147] bg-[#232428] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#949ba4]">
                Readiness Checks (<code className="text-[#dbdee1]">/ready</code>)
              </h2>
              <StatusBadge
                ok={ready?.status === 'ok'}
                label={ready ? ready.status.replace('_', ' ') : 'Error'}
              />
            </div>

            {readyError ? (
              <p className="rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-xs text-[#f27477]">
                {readyError}
              </p>
            ) : (
              <div className="space-y-2">
                <CheckCard name="PostgreSQL" status={ready?.checks.postgres} />
                <CheckCard name="Redis" status={ready?.checks.redis} />
              </div>
            )}

            {ready && (
              <p className="mt-3 text-right text-xs text-[#949ba4]" title={ready.timestamp}>
                Probe timestamp: {new Date(ready.timestamp).toLocaleTimeString()}
              </p>
            )}
          </div>
        </section>

        <footer className="mt-5 flex items-center justify-between border-t border-[#3f4147] pt-4 text-xs text-[#949ba4]">
          <Link to="/" className="text-[#00a8fc] hover:underline">
            Back to app
          </Link>
          <span>
            {lastCheckedAt ? `Last checked ${new Date(lastCheckedAt).toLocaleTimeString()}` : 'Not checked yet'}
          </span>
        </footer>
      </div>
    </main>
  );
}
