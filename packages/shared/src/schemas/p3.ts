// Shared P3 contract: friend/DM privacy rules, DM mute/hide/reopen,
// and group DM rename/add/remove/leave/owner transfer.

import { z } from 'zod';

export const GROUP_DM_MAX_MEMBERS = 10;

export const WhoCanFriendSchema = z.enum(['everyone', 'friends_of_friends', 'nobody']);
export type WhoCanFriend = z.infer<typeof WhoCanFriendSchema>;

export const WhoCanDmSchema = z.enum(['everyone', 'shared_space', 'friends_only', 'nobody']);
export type WhoCanDm = z.infer<typeof WhoCanDmSchema>;

export const DmSettingsUpdateRequestSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  muted: z.boolean().optional(),
  hidden: z.boolean().optional(),
});
export type DmSettingsUpdateRequest = z.infer<typeof DmSettingsUpdateRequestSchema>;

export const AddDmMemberRequestSchema = z.object({
  userId: z.string().min(1),
});
export type AddDmMemberRequest = z.infer<typeof AddDmMemberRequestSchema>;

export const TransferDmOwnerRequestSchema = z.object({
  newOwnerId: z.string().min(1),
});
export type TransferDmOwnerRequest = z.infer<typeof TransferDmOwnerRequestSchema>;

export const UpdatePrivacySettingsRequestSchema = z.object({
  whoCanFriend: WhoCanFriendSchema.optional(),
  whoCanDm: WhoCanDmSchema.optional(),
});
export type UpdatePrivacySettingsRequest = z.infer<typeof UpdatePrivacySettingsRequestSchema>;
