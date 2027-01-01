// client/src/lib/v5Api.ts
// Typed REST API wrappers for V5 features: presigned S3/MinIO uploads, notifications,
// outgoing webhooks with delivery history, and BullMQ dead-letter queue inspection.

import {
  ConfirmUploadResponseSchema,
  CreateWebhookResponseSchema,
  DeadLetterResponseSchema,
  DownloadUrlResponseSchema,
  ListNotificationsResponseSchema,
  ListWebhookDeliveriesResponseSchema,
  ListWebhooksResponseSchema,
  PresignUploadResponseSchema,
  type ConfirmUploadRequest,
  type ConfirmUploadResponse,
  type CreateWebhookRequest,
  type CreateWebhookResponse,
  type DownloadUrlResponse,
  type FailedJobPublic,
  type ListNotificationsResponse,
  type PresignUploadRequest,
  type PresignUploadResponse,
  type WebhookDeliveryPublic,
  type WebhookPublic,
} from '@echosphere/shared';
import { ApiError, apiFetch, parseErrorResponse } from './api';

async function parseOrThrow<T>(
  response: Response,
  schema: { safeParse: (input: unknown) => { success: true; data: T } | { success: false } },
  label: string,
): Promise<T> {
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
  const json: unknown = await response.json();
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(500, 'INVALID_RESPONSE', `Server returned an unexpected ${label} payload.`);
  }
  return parsed.data;
}

// --- Presigned S3/MinIO uploads ---

export async function presignUploadApi(
  payload: PresignUploadRequest,
): Promise<PresignUploadResponse> {
  const response = await apiFetch('/api/v1/uploads/presign', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseOrThrow(response, PresignUploadResponseSchema, 'presign');
}

// Uploads the raw File directly to MinIO/S3 using the short-lived presigned PUT URL.
// Uses plain fetch (not apiFetch) because S3 rejects our JWT Authorization header on presigned URLs.
export async function uploadFileToPresignedUrl(uploadUrl: string, file: File): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type,
    },
    body: file,
  });
  if (!response.ok) {
    throw new ApiError(response.status, 'UPLOAD_FAILED', `Storage upload failed (${response.status}).`);
  }
}

export async function confirmUploadApi(
  payload: ConfirmUploadRequest,
): Promise<ConfirmUploadResponse> {
  const response = await apiFetch('/api/v1/uploads/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseOrThrow(response, ConfirmUploadResponseSchema, 'upload confirm');
}

export async function getDownloadUrlApi(attachmentId: string): Promise<DownloadUrlResponse> {
  const response = await apiFetch(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}/download`,
  );
  return parseOrThrow(response, DownloadUrlResponseSchema, 'download url');
}

// --- Notifications ---

export async function listNotificationsApi(): Promise<ListNotificationsResponse> {
  const response = await apiFetch('/api/v1/notifications');
  return parseOrThrow(response, ListNotificationsResponseSchema, 'notifications');
}

export async function markNotificationReadApi(notificationId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function markAllNotificationsReadApi(): Promise<void> {
  const response = await apiFetch('/api/v1/notifications/read-all', { method: 'POST' });
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

// --- Outgoing webhooks ---

export async function listWebhooksApi(serverId: string): Promise<WebhookPublic[]> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/webhooks`);
  const data = await parseOrThrow(response, ListWebhooksResponseSchema, 'webhooks');
  return data.webhooks;
}

export async function createWebhookApi(
  serverId: string,
  payload: CreateWebhookRequest,
): Promise<CreateWebhookResponse> {
  const response = await apiFetch(`/api/v1/servers/${encodeURIComponent(serverId)}/webhooks`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseOrThrow(response, CreateWebhookResponseSchema, 'webhook create');
}

export async function deleteWebhookApi(serverId: string, webhookId: string): Promise<void> {
  const response = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/webhooks/${encodeURIComponent(webhookId)}`,
    { method: 'DELETE' },
  );
  if (!response.ok && response.status !== 204) {
    throw await parseErrorResponse(response);
  }
}

export async function listWebhookDeliveriesApi(
  serverId: string,
  webhookId: string,
): Promise<WebhookDeliveryPublic[]> {
  const response = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/webhooks/${encodeURIComponent(webhookId)}/deliveries`,
  );
  const data = await parseOrThrow(response, ListWebhookDeliveriesResponseSchema, 'deliveries');
  return data.deliveries;
}

// --- Dead-letter queue view ---

export async function listDeadLetterJobsApi(serverId: string): Promise<FailedJobPublic[]> {
  const response = await apiFetch(
    `/api/v1/servers/${encodeURIComponent(serverId)}/queues/dead-letter`,
  );
  const data = await parseOrThrow(response, DeadLetterResponseSchema, 'dead-letter');
  return data.failedJobs;
}
