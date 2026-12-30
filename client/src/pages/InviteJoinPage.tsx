// client/src/pages/InviteJoinPage.tsx
// Protected route (/invite and /invite/:code) for joining a server using an invite code.

import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { joinInviteApi } from '../lib/workspaceApi';

export default function InviteJoinPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();

  const [code, setCode] = useState(routeCode ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);

  const handleJoin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Please enter an invite code.');
      return;
    }

    setIsJoining(true);
    setError(null);
    try {
      const server = await joinInviteApi(trimmed);
      navigate(`/channels/${server.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join server with that invite.');
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#1e1f22] px-4 py-12 text-[#f2f3f5]">
      <div className="w-full max-w-md rounded-xl border border-[#3f4147] bg-[#2b2d31] p-7 shadow-2xl">
        <h1 className="text-xl font-semibold text-[#f2f3f5]">Join a Server</h1>
        <p className="mt-1 text-sm text-[#949ba4]">
          Enter an invite code shared with you to join a server.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-[#da373c]/40 bg-[#da373c]/10 px-3 py-2 text-sm text-[#f27477]"
          >
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleJoin(e)} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="invite-code-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#b5bac1]"
            >
              Invite Code
            </label>
            <input
              id="invite-code-input"
              type="text"
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Paste invite code"
              className="w-full rounded-md border border-[#1e1f22] bg-[#1e1f22] px-3 py-2 font-mono text-sm text-[#f2f3f5] outline-none focus:border-[#5865f2]"
            />
          </div>

          <button
            type="submit"
            disabled={isJoining}
            className="w-full cursor-pointer rounded-md bg-[#5865f2] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#4752c4] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isJoining ? 'Joining…' : 'Join Server'}
          </button>
        </form>

        <p className="mt-5 text-sm text-[#949ba4]">
          <Link to="/" className="text-[#00a8fc] hover:underline">
            Back to workspace
          </Link>
        </p>
      </div>
    </main>
  );
}
