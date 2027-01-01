// client/src/components/workspace/MemberList.tsx
// People directory grouped by role (OWNER, ADMIN, MEMBER) with live presence dots.
// Uses hasPermission from @echosphere/shared to hide Kick and Change Role actions the user cannot perform.

import { hasPermission, type ServerMemberPublic, type ServerRole } from '@echosphere/shared';
import { Avatar, Badge, Button, cn } from '../../ui';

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
    <div className="flex flex-1 flex-col overflow-y-auto px-3 py-4">
      {ROLE_SECTIONS.map(({ role, label }) => {
        const group = members.filter((m) => m.role === role);
        if (group.length === 0) return null;

        return (
          <section key={role} className="mb-5">
            <h3 className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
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
                    className={cn(
                      'group flex items-center justify-between gap-2 rounded-[10px] px-2 py-1.5 transition hover:bg-surface-hover',
                      !isOnline && 'opacity-65',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={member.username} size="sm" online={isOnline} />
                      <span className="truncate text-sm font-medium text-text">
                        {member.username}
                      </span>
                      {member.isBot && <Badge variant="teal">Bot</Badge>}
                    </div>

                    {(showRoleToggle || showKick) && (
                      <div className="hidden shrink-0 items-center gap-1 group-hover:flex">
                        {showRoleToggle && (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() =>
                              void onChangeMemberRole(
                                member.userId,
                                member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN',
                              )
                            }
                          >
                            {member.role === 'ADMIN' ? 'Demote' : 'Admin'}
                          </Button>
                        )}
                        {showKick && (
                          <Button
                            variant="danger"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            onClick={() => void onKickMember(member.userId)}
                          >
                            Kick
                          </Button>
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
    </div>
  );
}
