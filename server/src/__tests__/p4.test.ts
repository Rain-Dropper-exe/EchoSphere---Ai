// Automated Vitest tests for P4 64-bit BigInt permission evaluation (`computePermissions`)
// and role hierarchy (`canManageRole`).

import {
  ALL_PERMISSIONS,
  canManageRole,
  computePermissions,
  hasPerm,
  PERMISSIONS,
} from '@echosphere/shared';
import { describe, expect, it } from 'vitest';

describe('P4 computePermissions truth table & role hierarchy', () => {
  it('grants ALL_PERMISSIONS to Space owner and Administrator regardless of deny overwrites', () => {
    const ownerBits = computePermissions({
      isOwner: true,
      everyonePermissions: 0n,
      rolePermissions: [],
      overwrites: [{ targetType: 'member', allow: 0n, deny: ALL_PERMISSIONS }],
    });
    expect(ownerBits).toBe(ALL_PERMISSIONS);

    const adminBits = computePermissions({
      isOwner: false,
      everyonePermissions: 0n,
      rolePermissions: [PERMISSIONS.Administrator],
      overwrites: [{ targetType: 'everyone', allow: 0n, deny: ALL_PERMISSIONS }],
    });
    expect(adminBits).toBe(ALL_PERMISSIONS);
    expect(hasPerm(adminBits, PERMISSIONS.BanMembers)).toBe(true);
  });

  it('unions @everyone and multiple role permissions cleanly', () => {
    const bits = computePermissions({
      isOwner: false,
      everyonePermissions: PERMISSIONS.ViewRoom | PERMISSIONS.SendMessages,
      rolePermissions: [PERMISSIONS.ManageMessages, PERMISSIONS.KickMembers],
    });
    expect(hasPerm(bits, PERMISSIONS.ViewRoom)).toBe(true);
    expect(hasPerm(bits, PERMISSIONS.ManageMessages)).toBe(true);
    expect(hasPerm(bits, PERMISSIONS.KickMembers)).toBe(true);
    expect(hasPerm(bits, PERMISSIONS.BanMembers)).toBe(false);
  });

  it('applies room overwrites in strict precedence: @everyone -> role union -> member', () => {
    const bits = computePermissions({
      isOwner: false,
      everyonePermissions: PERMISSIONS.ViewRoom | PERMISSIONS.SendMessages,
      rolePermissions: [],
      overwrites: [
        // @everyone denies SendMessages in this room
        { targetType: 'everyone', allow: 0n, deny: PERMISSIONS.SendMessages },
        // Role A allows SendMessages, Role B denies AddReactions
        { targetType: 'role', allow: PERMISSIONS.SendMessages, deny: PERMISSIONS.AddReactions },
        // Member overwrite explicitly denies SendMessages again (wins!)
        { targetType: 'member', allow: PERMISSIONS.AddReactions, deny: PERMISSIONS.SendMessages },
      ],
    });
    expect(hasPerm(bits, PERMISSIONS.ViewRoom)).toBe(true);
    expect(hasPerm(bits, PERMISSIONS.SendMessages)).toBe(false);
    expect(hasPerm(bits, PERMISSIONS.AddReactions)).toBe(true);
  });

  it('enforces numeric role hierarchy in canManageRole', () => {
    expect(canManageRole(0, 10, true)).toBe(true); // owner always wins
    expect(canManageRole(5, 3, false)).toBe(true);
    expect(canManageRole(5, 5, false)).toBe(false);
    expect(canManageRole(2, 5, false)).toBe(false);
  });
});
