// client/src/lib/p4Api.ts
// Typed REST API client for P4 Space roles, bans, and audit log.

import {
  AuditLogEntryPublicSchema,
  RolePublicSchema,
  type AuditLogEntryPublic,
  type CreateBanRequest,
  type CreateRoleRequest,
  type RolePublic,
} from '@echosphere/shared';
import { apiFetch, parseErrorResponse } from './api';

export async function listRolesApi(serverId: string): Promise<RolePublic[]> {
  const res = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/roles`);
  if (!res.ok) throw await parseErrorResponse(res);
  const json = (await res.json()) as { roles?: unknown };
  const parsed = RolePublicSchema.array().safeParse(json.roles ?? []);
  return parsed.success ? parsed.data : [];
}

export async function createRoleApi(
  serverId: string,
  payload: CreateRoleRequest,
): Promise<RolePublic> {
  const res = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/roles`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw await parseErrorResponse(res);
  const data = (await res.json()) as { role: RolePublic };
  return data.role;
}

export async function deleteRoleApi(serverId: string, roleId: string): Promise<void> {
  const res = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/roles/${encodeURIComponent(roleId)}`,
    { method: 'DELETE' },
  );
  if (!res.ok && res.status !== 204) throw await parseErrorResponse(res);
}

export async function banMemberApi(serverId: string, payload: CreateBanRequest): Promise<void> {
  const res = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/bans`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok && res.status !== 201 && res.status !== 204) throw await parseErrorResponse(res);
}

export async function listAuditLogApi(serverId: string): Promise<AuditLogEntryPublic[]> {
  const res = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/audit-log`);
  if (!res.ok) throw await parseErrorResponse(res);
  const json = (await res.json()) as { entries?: unknown };
  const parsed = AuditLogEntryPublicSchema.array().safeParse(json.entries ?? []);
  return parsed.success ? parsed.data : [];
}
