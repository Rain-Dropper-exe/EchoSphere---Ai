// 64-bit BigInt permission bitfield and pure permission evaluator for EchoSphere Spaces.
// Shared between server (enforcement) and client (UI visibility) as the single source of truth.

export const PERMISSIONS = {
  ViewRoom: 1n << 0n,
  ReadHistory: 1n << 1n,
  SendMessages: 1n << 2n,
  SendInThreads: 1n << 3n,
  EmbedLinks: 1n << 4n,
  AttachFiles: 1n << 5n,
  AddReactions: 1n << 6n,
  UseExternalEmoji: 1n << 7n,
  MentionEveryone: 1n << 8n,
  ManageMessages: 1n << 9n,
  CreateInvite: 1n << 10n,
  ChangeNickname: 1n << 11n,
  ManageNicknames: 1n << 12n,
  Connect: 1n << 13n,
  Speak: 1n << 14n,
  Video: 1n << 15n,
  ScreenShare: 1n << 16n,
  UseSoundboard: 1n << 17n,
  UseVoiceActivity: 1n << 18n,
  MuteMembers: 1n << 19n,
  DeafenMembers: 1n << 20n,
  MoveMembers: 1n << 21n,
  ManageRooms: 1n << 22n,
  ManageRoles: 1n << 23n,
  ManageSpace: 1n << 24n,
  ManageEmoji: 1n << 25n,
  ManageWebhooks: 1n << 26n,
  ViewAuditLog: 1n << 27n,
  KickMembers: 1n << 28n,
  BanMembers: 1n << 29n,
  TimeoutMembers: 1n << 30n,
  Administrator: 1n << 31n,
} as const;

export type PermissionFlagName = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS: bigint = Object.values(PERMISSIONS).reduce(
  (acc, bit) => acc | bit,
  0n,
);

export const DEFAULT_EVERYONE_PERMISSIONS: bigint =
  PERMISSIONS.ViewRoom |
  PERMISSIONS.ReadHistory |
  PERMISSIONS.SendMessages |
  PERMISSIONS.SendInThreads |
  PERMISSIONS.EmbedLinks |
  PERMISSIONS.AttachFiles |
  PERMISSIONS.AddReactions |
  PERMISSIONS.CreateInvite |
  PERMISSIONS.ChangeNickname |
  PERMISSIONS.Connect |
  PERMISSIONS.Speak |
  PERMISSIONS.Video |
  PERMISSIONS.ScreenShare |
  PERMISSIONS.UseSoundboard |
  PERMISSIONS.UseVoiceActivity;

export interface PermissionOverwriteInput {
  targetType: 'everyone' | 'role' | 'member';
  allow: bigint;
  deny: bigint;
}

export interface ComputePermissionsInput {
  isOwner: boolean;
  everyonePermissions: bigint;
  rolePermissions: bigint[];
  overwrites?: PermissionOverwriteInput[];
}

// Evaluates effective permissions following strict precedence:
// 1. Space owner -> ALL_PERMISSIONS
// 2. @everyone | union of member role bits
// 3. Administrator -> ALL_PERMISSIONS (bypasses room overwrites)
// 4. Room overwrites: @everyone deny/allow -> role union deny/allow -> member deny/allow
export function computePermissions(input: ComputePermissionsInput): bigint {
  if (input.isOwner) {
    return ALL_PERMISSIONS;
  }

  let bits = input.everyonePermissions;
  for (const roleBits of input.rolePermissions) {
    bits |= roleBits;
  }

  if ((bits & PERMISSIONS.Administrator) === PERMISSIONS.Administrator) {
    return ALL_PERMISSIONS;
  }

  const overwrites = input.overwrites ?? [];

  for (const ow of overwrites) {
    if (ow.targetType === 'everyone') {
      bits = (bits & ~ow.deny) | ow.allow;
    }
  }

  let roleDeny = 0n;
  let roleAllow = 0n;
  for (const ow of overwrites) {
    if (ow.targetType === 'role') {
      roleDeny |= ow.deny;
      roleAllow |= ow.allow;
    }
  }
  bits = (bits & ~roleDeny) | roleAllow;

  for (const ow of overwrites) {
    if (ow.targetType === 'member') {
      bits = (bits & ~ow.deny) | ow.allow;
    }
  }

  return bits;
}

export function hasPerm(bits: bigint, flag: bigint): boolean {
  if ((bits & PERMISSIONS.Administrator) === PERMISSIONS.Administrator) {
    return true;
  }
  return (bits & flag) === flag;
}

// Higher numeric position = higher rank in the role hierarchy.
export function canManageRole(
  actorHighestPos: number,
  targetPos: number,
  isOwner: boolean,
): boolean {
  if (isOwner) return true;
  return actorHighestPos > targetPos;
}
