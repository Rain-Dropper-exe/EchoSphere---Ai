// client/src/components/workspace/MemberList.tsx
// Right-side member directory grouped by role (OWNER, ADMIN, MEMBER).
// Uses hasPermission from @discord/shared to hide Kick and Change Role actions the user cannot perform.

import { hasPermission, type ServerMemberPublic, type ServerRole } from '@discord/shared';

interface MemberListProps {
  members: ServerMemberPublic[];
  onlineUserIds: Set<string>;
  myRole: ServerRole;
  currentUserId: string;
  onKickMember: (userId: string) => Promise<void>;
  onChangeMemberRole: (userId: string, role: 'ADMIN' | 'MEMBER') => Promise<void>;
}

const ROLE_SECTIONS: Array<{ role: ServerRole; label: string }> = [
  { role: 'OWNER', label: 'Owner' },
  { role: 'ADMIN', label: 'Admins' },
  { role: 'MEMBER', label: 'Members' },
];

export default function MemberList({
  members,
  onlineUserIds,
  myRole,
  currentUserId,
  onKickMember,
  onChangeMemberRole,
}: MemberListProps) {
  const canKick = hasPermission(myRole, 'member:kick');
  const canChangeRole = hasPermission(myRole, 'member:change_role');

  return (
    <aside className="hidden w-60 shrink-0 flex-col overflow-y-auto bg-[#2b2d31] px-3 py-4 lg:flex">
      {ROLE_SECTIONS.map(({ role, label }) => {
        const group = members.filter((m) => m.role === role);
        if (group.length === 0) {
          return null;
        }
        return (
          <section key={role} className="mb-4">
            <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#949ba4]">
              {label} — {group.length}
            </h3>
            <ul className="space-y-1">
              {group.map((member) => {
                const isSelf = member.userId === currentUserId;
                const isOwner = member.role === 'OWNER';
                const isOnline = onlineUserIds.has(member.userId);
                const showKick = canKick && !isSelf && !isOwner;
                const showRoleToggle = canChangeRole && !isSelf && !isOwner;

                return (
                  <li
                    key={member.userId}
                    className={`group flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-[#35373c] ${
                      isOnline ? 'opacity-100' : 'opacity-60'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="relative shrink-0">
                        <div
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#3f4147] text-[10px] font-semibold text-[#f2f3f5]"
                          aria-hidden="true"
                        >
                          {member.username.slice(0, 2).toUpperCase()}
                        </div>
                        <span
                          title={isOnline ? 'Online' : 'Offline'}
                          aria-label={isOnline ? 'Online' : 'Offline'}
                          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#2b2d31] ${
                            isOnline ? 'bg-[#23a55a]' : 'bg-[#80848e]'
                          }`}
                        />
                      </div>
                      <span className="truncate text-sm text-[#dbdee1]">{member.username}</span>
                      {member.isBot && (
                        <span className="shrink-0 rounded bg-[#5865f2] px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                          Bot
                        </span>
                      )}
                    </div>

                    {(showRoleToggle || showKick) && (
                      <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                        {showRoleToggle && (
                          <button
                            type="button"
                            onClick={() =>
                              void onChangeMemberRole(
                                member.userId,
                                member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                              )
                            }
                            title={member.role === 'ADMIN' ? 'Demote to member' : 'Promote to admin'}
                            className="cursor-pointer rounded bg-[#1e1f22] px-1.5 py-0.5 text-[10px] text-[#dbdee1] hover:bg-[#5865f2] hover:text-white"
                          >
                            {member.role === 'ADMIN' ? 'Demote' : 'Admin'}
                          </button>
                        )}
                        {showKick && (
                          <button
                            type="button"
                            onClick={() => void onKickMember(member.userId)}
                            title="Kick member"
                            className="cursor-pointer rounded bg-[#1e1f22] px-1.5 py-0.5 text-[10px] text-[#f27477] hover:bg-[#da373c] hover:text-white"
                          >
                            Kick
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </aside>
  );
}
