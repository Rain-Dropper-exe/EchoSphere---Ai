// client/src/components/workspace/InviteModal.tsx
// Modal for OWNER/ADMIN users to create, copy, list, and revoke server invite links.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { InvitePublic } from '@echosphere/shared';
import { createInviteApi, listInvitesApi, revokeInviteApi } from '../../lib/workspaceApi';

interface InviteModalProps {
  serverId: string;
  serverName: string;
  onClose: () => void;
}

export default function InviteModal({ serverId, serverName, onClose }: InviteModalProps) {
  const [invites, setInvites] = useState<InvitePublic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadInvites = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await listInvitesApi(serverId);
      setInvites(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load invites.');
    } finally {
      setIsLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const handleCreate = async () => {
    setIsCreating(true);
    setError(null);
    try {
      const created = await createInviteApi(serverId, {});
      setInvites((prev) => [created, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invite.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleRevoke = async (inviteId: string) => {
    setError(null);
    try {
      await revokeInviteApi(serverId, inviteId);
      setInvites((prev) => prev.filter((item) => item.id !== inviteId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke invite.');
    }
  };

  const handleCopy = async (invite: InvitePublic) => {
    const url = `${window.location.origin}/invite/${invite.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invite.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError(`Copy failed. Invite link: ${url}`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#3f4147] bg-[#2b2d31] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="invite-modal-title" className="text-lg font-semibold text-[#f2f3f5]">
              Invites for {serverName}
            </h2>
            <p className="mt-1 text-xs text-[#949ba4]">
              Share an invite link so other accounts can join this server.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={isCreating}
            className="cursor-pointer rounded-md bg-[#5865f2] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#4752c4] disabled:opacity-60"
          >
            {isCreating ? 'Creating…' : 'New Invite'}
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

        <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
          {isLoading ? (
            <p className="text-sm text-[#949ba4]">Loading invites…</p>
          ) : invites.length === 0 ? (
            <p className="text-sm text-[#949ba4]">No active invites yet. Create one above.</p>
          ) : (
            invites.map((invite) => (
              <div
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#3f4147] bg-[#232428] px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm text-[#f2f3f5]">{invite.code}</p>
                  <p className="text-[11px] text-[#949ba4]">
                    Uses: {invite.uses}
                    {invite.maxUses ? ` / ${invite.maxUses}` : ''}
                    {invite.expiresAt
                      ? ` · Expires ${new Date(invite.expiresAt).toLocaleDateString()}`
                      : ' · Never expires'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopy(invite)}
                    className="cursor-pointer rounded bg-[#313338] px-2.5 py-1 text-xs font-medium text-[#dbdee1] hover:bg-[#404249]"
                  >
                    {copiedId === invite.id ? 'Copied' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRevoke(invite.id)}
                    className="cursor-pointer rounded bg-[#da373c]/20 px-2.5 py-1 text-xs font-medium text-[#f27477] hover:bg-[#da373c] hover:text-white"
                  >
                    Revoke
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-md bg-[#313338] px-4 py-2 text-sm font-medium text-[#dbdee1] hover:bg-[#404249]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
