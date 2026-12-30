// Shared V7 contract: voice/video/screen-share signaling payloads (mediasoup SFU)
// and custom user status / activity ("Playing", "Watching", etc.).

import { z } from 'zod';

// --- Voice signaling event names ---

export const VOICE_EVENTS = {
  // Client -> Server (ack-based RPCs over Socket.IO)
  JOIN: 'voice:join',
  LEAVE: 'voice:leave',
  CREATE_TRANSPORT: 'voice:create-transport',
  CONNECT_TRANSPORT: 'voice:connect-transport',
  PRODUCE: 'voice:produce',
  CONSUME: 'voice:consume',
  RESUME: 'voice:resume',
  STATE: 'voice:state',

  // Server -> Client broadcasts
  PARTICIPANTS: 'voice:participants',
  NEW_PRODUCER: 'voice:new-producer',
  PRODUCER_CLOSED: 'voice:producer-closed',
  SPEAKING: 'voice:speaking',
  STATE_UPDATED: 'voice:state',
} as const;

export const MediaKindSchema = z.enum(['audio', 'video']);
export type MediaKind = z.infer<typeof MediaKindSchema>;

export const MediaSourceSchema = z.enum(['mic', 'camera', 'screen']);
export type MediaSource = z.infer<typeof MediaSourceSchema>;

export const VoiceParticipantStateSchema = z.object({
  userId: z.string(),
  username: z.string(),
  muted: z.boolean(),
  deafened: z.boolean(),
  cameraOn: z.boolean(),
  screenSharing: z.boolean(),
  speaking: z.boolean().default(false),
});
export type VoiceParticipantState = z.infer<typeof VoiceParticipantStateSchema>;

export const VoiceJoinPayloadSchema = z.object({
  channelId: z.string(),
});
export type VoiceJoinPayload = z.infer<typeof VoiceJoinPayloadSchema>;

export const VoiceCreateTransportPayloadSchema = z.object({
  channelId: z.string(),
  direction: z.enum(['send', 'recv']),
});
export type VoiceCreateTransportPayload = z.infer<typeof VoiceCreateTransportPayloadSchema>;

export const VoiceConnectTransportPayloadSchema = z.object({
  channelId: z.string(),
  transportId: z.string(),
  dtlsParameters: z.record(z.unknown()),
});
export type VoiceConnectTransportPayload = z.infer<typeof VoiceConnectTransportPayloadSchema>;

export const VoiceProducePayloadSchema = z.object({
  channelId: z.string(),
  transportId: z.string(),
  kind: MediaKindSchema,
  rtpParameters: z.record(z.unknown()),
  source: MediaSourceSchema.default('mic'),
});
export type VoiceProducePayload = z.infer<typeof VoiceProducePayloadSchema>;

export const VoiceConsumePayloadSchema = z.object({
  channelId: z.string(),
  transportId: z.string(),
  producerId: z.string(),
  rtpCapabilities: z.record(z.unknown()),
});
export type VoiceConsumePayload = z.infer<typeof VoiceConsumePayloadSchema>;

export const VoiceResumePayloadSchema = z.object({
  channelId: z.string(),
  consumerId: z.string(),
});
export type VoiceResumePayload = z.infer<typeof VoiceResumePayloadSchema>;

export const VoiceStateUpdatePayloadSchema = z.object({
  channelId: z.string(),
  muted: z.boolean().optional(),
  deafened: z.boolean().optional(),
  cameraOn: z.boolean().optional(),
  screenSharing: z.boolean().optional(),
});
export type VoiceStateUpdatePayload = z.infer<typeof VoiceStateUpdatePayloadSchema>;

// --- User custom status & activity ---

export const ActivityTypeSchema = z.enum(['PLAYING', 'WATCHING', 'LISTENING', 'CUSTOM']);
export type ActivityType = z.infer<typeof ActivityTypeSchema>;

export const UpdateStatusRequestSchema = z.object({
  statusText: z.string().trim().max(80).nullable().optional(),
  activityType: ActivityTypeSchema.nullable().optional(),
  activityText: z.string().trim().max(80).nullable().optional(),
});
export type UpdateStatusRequest = z.infer<typeof UpdateStatusRequestSchema>;

export const UserStatusResponseSchema = z.object({
  statusText: z.string().nullable(),
  activityType: ActivityTypeSchema.nullable(),
  activityText: z.string().nullable(),
});
export type UserStatusResponse = z.infer<typeof UserStatusResponseSchema>;
