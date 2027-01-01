// Automated Vitest tests for V7 voice room registry, disconnect cleanup,
// and custom status / activity validation.

import { UpdateStatusRequestSchema } from '@echosphere/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/prisma.js', () => ({
  prisma: {},
}));

describe('V7 Voice Room Registry & Status Validation', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL ??= 'postgresql://test:test@localhost:5432/test';
    process.env.REDIS_URL ??= 'redis://localhost:6379';
    process.env.JWT_ACCESS_SECRET ??= 'test-secret-that-is-at-least-32-characters-long';
  });

  it('tracks voice room participants, updates mute/deafen/camera state, and cleans up on disconnect', async () => {
    const { VoiceRoomRegistry } = await import('../sockets/voiceSignaling.js');
    const registry = new VoiceRoomRegistry();

    const joined = registry.join('vc_1', {
      userId: 'u_alice',
      username: 'alice',
      muted: false,
      deafened: false,
      cameraOn: false,
      screenSharing: false,
      speaking: false,
    });
    expect(joined).toHaveLength(1);

    const updated = registry.updateState('vc_1', 'u_alice', {
      muted: true,
      screenSharing: true,
    });
    expect(updated?.muted).toBe(true);
    expect(updated?.screenSharing).toBe(true);

    // Moving to another voice channel automatically leaves the previous room
    registry.join('vc_2', {
      userId: 'u_alice',
      username: 'alice',
      muted: false,
      deafened: false,
      cameraOn: false,
      screenSharing: false,
      speaking: false,
    });
    expect(registry.getParticipants('vc_1')).toHaveLength(0);
    expect(registry.getParticipants('vc_2')).toHaveLength(1);

    // Abrupt disconnect removes user cleanly
    const cleanup = registry.leaveAll('u_alice');
    expect(cleanup.channelId).toBe('vc_2');
    expect(cleanup.participants).toHaveLength(0);
  });

  it('validates custom status and activity payloads', () => {
    const valid = UpdateStatusRequestSchema.safeParse({
      statusText: 'Shipping V7!',
      activityType: 'PLAYING',
      activityText: 'TypeScript',
    });
    expect(valid.success).toBe(true);

    const invalidType = UpdateStatusRequestSchema.safeParse({
      activityType: 'TELEPORTING',
    });
    expect(invalidType.success).toBe(false);

    const tooLong = UpdateStatusRequestSchema.safeParse({
      statusText: 'x'.repeat(81),
    });
    expect(tooLong.success).toBe(false);
  });
});
