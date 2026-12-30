// Shared V5 contract: presigned file uploads, attachments, notifications,
// outgoing webhooks + deliveries, slash command registry, and queue dead-letter views.

import { z } from 'zod';

// Named upload policy constants (10 MB max, explicit MIME allowlist).
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const PRESIGN_EXPIRES_IN_SECONDS = 300;
export const ALLOWED_UPLOAD_CONTENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
] as const;

export const UploadPurposeSchema = z.enum(['attachment', 'avatar']);
export type UploadPurpose = z.infer<typeof UploadPurposeSchema>;

// --- Presigned uploads & attachments ---

export const PresignUploadRequestSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  contentType: z.enum(ALLOWED_UPLOAD_CONTENT_TYPES),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_UPLOAD_BYTES, `File size must be at most ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB`),
  purpose: UploadPurposeSchema.default('attachment'),
  channelId: z.string().optional(),
});
export type PresignUploadRequest = z.infer<typeof PresignUploadRequestSchema>;

export const PresignUploadResponseSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string(),
  expiresIn: z.number().int(),
});
export type PresignUploadResponse = z.infer<typeof PresignUploadResponseSchema>;

export const ConfirmUploadRequestSchema = z.object({
  objectKey: z.string().min(1),
  filename: z.string().trim().min(1).max(200),
  contentType: z.enum(ALLOWED_UPLOAD_CONTENT_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  purpose: UploadPurposeSchema.default('attachment'),
  messageId: z.string().optional(),
});
export type ConfirmUploadRequest = z.infer<typeof ConfirmUploadRequestSchema>;

export const AttachmentPublicSchema = z.object({
  id: z.string(),
  messageId: z.string().nullable(),
  filename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int(),
  downloadUrl: z.string().url(),
  createdAt: z.string(),
});
export type AttachmentPublic = z.infer<typeof AttachmentPublicSchema>;

export const ConfirmUploadResponseSchema = z.object({
  attachment: AttachmentPublicSchema.optional(),
  avatarUrl: z.string().url().optional(),
});
export type ConfirmUploadResponse = z.infer<typeof ConfirmUploadResponseSchema>;

export const DownloadUrlResponseSchema = z.object({
  downloadUrl: z.string().url(),
  expiresIn: z.number().int(),
});
export type DownloadUrlResponse = z.infer<typeof DownloadUrlResponseSchema>;

// --- Notifications ---

export const NotificationTypeSchema = z.enum(['mention', 'everyone']);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationPublicSchema = z.object({
  id: z.string(),
  userId: z.string(),
  serverId: z.string(),
  channelId: z.string(),
  messageId: z.string(),
  type: NotificationTypeSchema,
  excerpt: z.string(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type NotificationPublic = z.infer<typeof NotificationPublicSchema>;

export const ListNotificationsResponseSchema = z.object({
  notifications: z.array(NotificationPublicSchema),
  unreadCount: z.number().int(),
});
export type ListNotificationsResponse = z.infer<typeof ListNotificationsResponseSchema>;

// --- Outgoing webhooks ---

export const WEBHOOK_EVENT_TYPES = [
  'message.created',
  'message.updated',
  'message.deleted',
  'channel.created',
  'channel.deleted',
  'member.joined',
  'member.left',
  'command.invoked',
] as const;

export const WebhookEventTypeSchema = z.enum(WEBHOOK_EVENT_TYPES);
export type WebhookEventType = z.infer<typeof WebhookEventTypeSchema>;

export const CreateWebhookRequestSchema = z.object({
  url: z.string().url('Webhook URL must be a valid HTTP/HTTPS URL'),
  eventTypes: z.array(WebhookEventTypeSchema).min(1, 'Select at least one event type'),
});
export type CreateWebhookRequest = z.infer<typeof CreateWebhookRequestSchema>;

export const WebhookPublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  url: z.string(),
  eventTypes: z.array(WebhookEventTypeSchema),
  enabled: z.boolean(),
  createdAt: z.string(),
});
export type WebhookPublic = z.infer<typeof WebhookPublicSchema>;

export const CreateWebhookResponseSchema = z.object({
  webhook: WebhookPublicSchema,
  // Returned once on creation so admins can verify HMAC signatures on their receiver.
  secret: z.string(),
});
export type CreateWebhookResponse = z.infer<typeof CreateWebhookResponseSchema>;

export const ListWebhooksResponseSchema = z.object({
  webhooks: z.array(WebhookPublicSchema),
});
export type ListWebhooksResponse = z.infer<typeof ListWebhooksResponseSchema>;

export const WebhookDeliveryPublicSchema = z.object({
  id: z.string(),
  webhookId: z.string(),
  eventType: z.string(),
  attempt: z.number().int(),
  statusCode: z.number().int().nullable(),
  success: z.boolean(),
  responseBody: z.string().nullable(),
  deliveredAt: z.string(),
});
export type WebhookDeliveryPublic = z.infer<typeof WebhookDeliveryPublicSchema>;

export const ListWebhookDeliveriesResponseSchema = z.object({
  deliveries: z.array(WebhookDeliveryPublicSchema),
});
export type ListWebhookDeliveriesResponse = z.infer<typeof ListWebhookDeliveriesResponseSchema>;

// --- Slash commands ---

export const RegisterSlashCommandRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(32)
    .regex(/^[a-z0-9-]+$/, 'Command name may only contain lowercase letters, numbers, and hyphens'),
  description: z.string().trim().min(1).max(160),
});
export type RegisterSlashCommandRequest = z.infer<typeof RegisterSlashCommandRequestSchema>;

export const SlashCommandPublicSchema = z.object({
  id: z.string(),
  serverId: z.string(),
  botTokenId: z.string().nullable(),
  name: z.string(),
  description: z.string(),
  createdAt: z.string(),
});
export type SlashCommandPublic = z.infer<typeof SlashCommandPublicSchema>;

export const SlashCommandResponseSchema = z.object({
  command: SlashCommandPublicSchema,
});
export type SlashCommandResponse = z.infer<typeof SlashCommandResponseSchema>;

export const ListSlashCommandsResponseSchema = z.object({
  commands: z.array(SlashCommandPublicSchema),
});
export type ListSlashCommandsResponse = z.infer<typeof ListSlashCommandsResponseSchema>;

// --- Dead-letter queue view ---

export const FailedJobPublicSchema = z.object({
  queue: z.enum(['notifications', 'webhooks']),
  id: z.string(),
  name: z.string(),
  attemptsMade: z.number().int(),
  failedReason: z.string(),
  timestamp: z.number().int(),
});
export type FailedJobPublic = z.infer<typeof FailedJobPublicSchema>;

export const DeadLetterResponseSchema = z.object({
  failedJobs: z.array(FailedJobPublicSchema),
});
export type DeadLetterResponse = z.infer<typeof DeadLetterResponseSchema>;
