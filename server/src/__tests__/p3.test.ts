// Automated Vitest tests for P3 privacy enforcement, bidirectional block checks,
// and group DM membership/limit validation.

import {
  CreateDmRequestSchema,
  GROUP_DM_MAX_MEMBERS,
  WhoCanDmSchema,
  WhoCanFriendSchema,
} from '@echosphere/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/prisma.js', () => ({ prisma: {} }));
vi.mock('../lib/redis.js', () => ({ redis: { on: () => undefined } }));

describe('P3 Privacy rules & Group DM limits', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
  });
  it('enforces whoCanFriend privacy matrix and block precedence', async () => {
    const { evaluateFriendPrivacy } = await import('../modules/social/privacy.js');

    expect(evaluateFriendPrivacy('everyone', { isBlocked: true, isFriendOfFriend: true }).code).toBe(
      'USER_BLOCKED',
    );
    expect(evaluateFriendPrivacy('nobody', { isBlocked: false, isFriendOfFriend: true }).code).toBe(
      'PRIVACY_RESTRICTED',
    );
    expect(
      evaluateFriendPrivacy('friends_of_friends', { isBlocked: false, isFriendOfFriend: false })
        .allowed,
    ).toBe(false);
    expect(
      evaluateFriendPrivacy('friends_of_friends', { isBlocked: false, isFriendOfFriend: true })
        .allowed,
    ).toBe(true);
    expect(
      evaluateFriendPrivacy('everyone', { isBlocked: false, isFriendOfFriend: false }).allowed,
    ).toBe(true);
  });

  it('enforces whoCanDm privacy matrix and block precedence', async () => {
    const { evaluateDmPrivacy } = await import('../modules/social/privacy.js');

    expect(
      evaluateDmPrivacy('everyone', { isBlocked: true, isFriend: true, sharesSpace: true }).code,
    ).toBe('USER_BLOCKED');
    expect(
      evaluateDmPrivacy('friends_only', { isBlocked: false, isFriend: false, sharesSpace: true })
        .allowed,
    ).toBe(false);
    expect(
      evaluateDmPrivacy('friends_only', { isBlocked: false, isFriend: true, sharesSpace: false })
        .allowed,
    ).toBe(true);
    expect(
      evaluateDmPrivacy('shared_space', { isBlocked: false, isFriend: false, sharesSpace: false })
        .allowed,
    ).toBe(false);
    expect(
      evaluateDmPrivacy('shared_space', { isBlocked: false, isFriend: false, sharesSpace: true })
        .allowed,
    ).toBe(true);
  });

  it('validates group DM member limits and privacy enum schemas', () => {
    expect(WhoCanFriendSchema.safeParse('friends_of_friends').success).toBe(true);
    expect(WhoCanDmSchema.safeParse('shared_space').success).toBe(true);
    expect(
      CreateDmRequestSchema.safeParse({
        recipientUserIds: Array.from({ length: GROUP_DM_MAX_MEMBERS + 1 }, (_, i) => `u_${i}`),
      }).success,
    ).toBe(false);
  });
});
