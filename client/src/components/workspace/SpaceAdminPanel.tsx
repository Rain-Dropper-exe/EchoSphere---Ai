// client/src/components/workspace/SpaceAdminPanel.tsx
// Admin panel for P4 Space Roles (create/delete w/ color & permissions), Bans, and Audit Log.

import { Shield, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  DEFAULT_EVERYONE_PERMISSIONS,
  type AuditLogEntryPublic,
  type RolePublic,
} from '@echosphere/shared';
import {
  banMemberApi,
  createRoleApi,
  deleteRoleApi,
  listAuditLogApi,
  listRolesApi,
} from '../../lib/p4Api';
import { Badge, Button, Input, toast } from '../../ui';

export default function SpaceAdminPanel({ serverId }: { serverId: string }) {
  const [roles, setRoles] = useState<RolePublic[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntryPublic[]>([]);
  const [roleName, setRoleName] = useState('');
  const [roleColor, setRoleColor] = useState('#34C3A8');
  const [banUserId, setBanUserId] = useState('');
  const [banReason, setBanReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, a] = await Promise.all([listRolesApi(serverId), listAuditLogApi(serverId)]);
      setRoles(r);
      setAuditEntries(a);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load admin data.');
    }
  }, [serverId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateRole = async (e: FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;
    try {
      await createRoleApi(serverId, {
        name: roleName.trim(),
        color: roleColor,
        permissions: DEFAULT_EVERYONE_PERMISSIONS.toString(),
        hoist: false,
      });
      setRoleName('');
      toast.success('Role created');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create role.');
    }
  };

  const handleBan = async (e: FormEvent) => {
    e.preventDefault();
    if (!banUserId.trim()) return;
    try {
      await banMemberApi(serverId, {
        userId: banUserId.trim(),
        reason: banReason.trim() || undefined,
      });
      setBanUserId('');
      setBanReason('');
      toast.success('User banned');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not ban user.');
    }
  };

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-[12px] border border-border bg-bg p-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-accent" />
          <h3 className="text-sm font-semibold text-text">Roles ({roles.length})</h3>
        </div>
        <form onSubmit={(e) => void handleCreateRole(e)} className="flex flex-wrap gap-2">
          <Input
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            placeholder="Role name (e.g. Moderator)"
            className="flex-1 min-w-[160px]"
          />
          <input
            type="color"
            value={roleColor}
            onChange={(e) => setRoleColor(e.target.value)}
            className="h-10 w-12 cursor-pointer rounded-[8px] border border-border bg-surface-1 p-1"
          />
          <Button type="submit" size="sm">Create Role</Button>
        </form>
        <ul className="space-y-1.5">
          {roles.map((role) => (
            <li
              key={role.id}
              className="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-surface-1 px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: role.color ?? '#A39B8E' }}
                />
                <span className="text-sm font-medium text-text">{role.name}</span>
                {role.isEveryone && <Badge variant="outline">default</Badge>}
              </div>
              {!role.isEveryone && (
                <Button
                  variant="danger"
                  size="sm"
                  className="h-7 px-2"
                  onClick={() => void deleteRoleApi(serverId, role.id).then(load)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3 rounded-[12px] border border-border bg-bg p-4">
        <h3 className="text-sm font-semibold text-text">Ban Member</h3>
        <form onSubmit={(e) => void handleBan(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Input
            value={banUserId}
            onChange={(e) => setBanUserId(e.target.value)}
            placeholder="User ID"
          />
          <Input
            value={banReason}
            onChange={(e) => setBanReason(e.target.value)}
            placeholder="Reason (optional)"
          />
          <Button type="submit" variant="danger" size="sm">Ban</Button>
        </form>
      </section>

      <section className="space-y-2 rounded-[12px] border border-border bg-bg p-4">
        <h3 className="text-sm font-semibold text-text">Audit Log ({auditEntries.length})</h3>
        {auditEntries.length === 0 ? (
          <p className="text-xs text-text-muted">No moderation or role events recorded yet.</p>
        ) : (
          <ul className="max-h-48 space-y-1.5 overflow-y-auto">
            {auditEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-surface-1 px-3 py-1.5 text-xs"
              >
                <span className="font-mono text-text">{entry.action}</span>
                <span className="text-text-muted">
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
