// Shared P4 contract: roles, sections, room overwrites, bans, timeouts,
// nicknames, audit log entries, and custom emoji.

import { z } from 'zod';

// Bitfields travel over JSON as decimal strings because BigInt is not JSON-serializable.
export const BitfieldStringSchema = z.string().regex(/^\d+$/, 'Permission bitfield must be digits');

export const RolePublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  name: z.string(),
  color: z.string().nullable(),
  position: z.number().int(),
  permissions: BitfieldStringSchema,
  hoist: z.boolean(),
  isEveryone: z.boolean(),
  createdAt: z.string(),
});
export type RolePublic = z.infer<typeof RolePublicSchema>;

export const CreateRoleRequestSchema = z.object({
  name: z.string().trim().min(1).max(64),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  permissions: BitfieldStringSchema.default('0'),
  hoist: z.boolean().default(false),
});
export type CreateRoleRequest = z.infer<typeof CreateRoleRequestSchema>;

export const UpdateRoleRequestSchema = CreateRoleRequestSchema.partial().extend({
  position: z.number().int().min(0).optional(),
});
export type UpdateRoleRequest = z.infer<typeof UpdateRoleRequestSchema>;

export const SectionPublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  name: z.string(),
  position: z.number().int(),
});
export type SectionPublic = z.infer<typeof SectionPublicSchema>;

export const CreateSectionRequestSchema = z.object({
  name: z.string().trim().min(1).max(64),
  position: z.number().int().min(0).optional(),
});
export type CreateSectionRequest = z.infer<typeof CreateSectionRequestSchema>;

export const UpsertRoomOverwriteRequestSchema = z.object({
  targetType: z.enum(['role', 'member']),
  targetId: z.string().min(1),
  allow: BitfieldStringSchema.default('0'),
  deny: BitfieldStringSchema.default('0'),
});
export type UpsertRoomOverwriteRequest = z.infer<typeof UpsertRoomOverwriteRequestSchema>;

export const CreateBanRequestSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().max(240).optional(),
});
export type CreateBanRequest = z.infer<typeof CreateBanRequestSchema>;

export const TimeoutMemberRequestSchema = z.object({
  // null clears an active timeout
  timeoutUntil: z.string().datetime().nullable(),
});
export type TimeoutMemberRequest = z.infer<typeof TimeoutMemberRequestSchema>;

export const UpdateNicknameRequestSchema = z.object({
  nickname: z.string().trim().max(40).nullable(),
});
export type UpdateNicknameRequest = z.infer<typeof UpdateNicknameRequestSchema>;

export const AuditLogEntryPublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  actorId: z.string(),
  action: z.string(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  metadata: z.record(z.unknown()).nullable(),
  createdAt: z.string(),
});
export type AuditLogEntryPublic = z.infer<typeof AuditLogEntryPublicSchema>;

export const CreateCustomEmojiRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[a-zA-Z0-9_]+$/),
  imageUrl: z.string().url(),
});
export type CreateCustomEmojiRequest = z.infer<typeof CreateCustomEmojiRequestSchema>;

export const CustomEmojiPublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  name: z.string(),
  imageUrl: z.string(),
  createdAt: z.string(),
});
export type CustomEmojiPublic = z.infer<typeof CustomEmojiPublicSchema>;
