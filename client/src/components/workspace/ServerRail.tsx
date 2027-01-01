// client/src/components/workspace/ServerRail.tsx
// Leftmost vertical rail listing the user's servers, plus quick actions to create a server,
// join via invite code, or open the system health status page.

import { Link } from 'react-router-dom';
import type { ServerSummary } from '@echosphere/shared';

interface ServerRailProps {
  servers: ServerSummary[];
  activeServerId: string | null;
  onSelectServer: (serverId: string) => void;
  onOpenCreateServer: () => void;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  const second = words[1];
  if (first && second) {
    return `${first[0] ?? ''}${second[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export default function ServerRail({
  servers,
  activeServerId,
  onSelectServer,
  onOpenCreateServer,
}: ServerRailProps) {
  return (
    <nav
      aria-label="Servers"
      className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto bg-[#1e1f22] py-3"
    >
      {servers.map((server) => {
        const isActive = server.id === activeServerId;
        return (
          <div key={server.id} className="group relative flex w-full items-center justify-center">
            <span
              className={`absolute left-0 w-1 rounded-r-full bg-white transition-all ${
                isActive ? 'h-10' : 'h-0 group-hover:h-5'
              }`}
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => onSelectServer(server.id)}
              title={server.name}
              aria-label={server.name}
              aria-current={isActive ? 'page' : undefined}
              className={`flex h-12 w-12 cursor-pointer items-center justify-center text-sm font-semibold transition-all ${
                isActive
                  ? 'rounded-2xl bg-[#5865f2] text-white'
                  : 'rounded-full bg-[#313338] text-[#dbdee1] hover:rounded-2xl hover:bg-[#5865f2] hover:text-white'
              }`}
            >
              {getInitials(server.name)}
            </button>
          </div>
        );
      })}

      {servers.length > 0 && <div className="my-1 h-[2px] w-8 rounded-full bg-[#35363c]" />}

      <button
        type="button"
        onClick={onOpenCreateServer}
        title="Create a server"
        aria-label="Create a server"
        className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#313338] text-xl font-medium text-[#23a55a] transition-all hover:rounded-2xl hover:bg-[#23a55a] hover:text-white"
      >
        +
      </button>

      <Link
        to="/invite"
        title="Join a server by invite"
        aria-label="Join a server by invite"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-[#313338] text-xs font-semibold text-[#23a55a] transition-all hover:rounded-2xl hover:bg-[#23a55a] hover:text-white"
      >
        Join
      </Link>

      <div className="mt-auto pt-2">
        <Link
          to="/status"
          title="System health status"
          aria-label="System health status"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#313338] text-[10px] font-semibold text-[#949ba4] transition hover:bg-[#3f4147] hover:text-[#f2f3f5]"
        >
          OK
        </Link>
      </div>
    </nav>
  );
}
