// S3-compatible object storage helpers (MinIO locally, AWS S3 in Phase 3).
// Generates short-lived presigned PUT/GET URLs so file bytes flow directly
// between the browser and object storage without passing through Express.

import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PRESIGN_EXPIRES_IN_SECONDS } from '@echosphere/shared';
import { env } from './env.js';

// Sign URLs using S3_PUBLIC_ENDPOINT so Docker-internal `http://minio:9000`
// becomes `http://localhost:9000` inside presigned URLs sent to the browser.
const s3PublicClient = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_PUBLIC_ENDPOINT,
  // MinIO requires path-style URLs (`http://host/bucket/key`) rather than virtual-host DNS.
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
  },
});

// Strips path separators and unsafe characters from user-supplied filenames.
export function sanitizeFilename(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? 'file';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 120) : 'file';
}

export function buildObjectKey(
  purpose: 'attachment' | 'avatar',
  userId: string,
  id: string,
  filename: string,
): string {
  const safe = sanitizeFilename(filename);
  const folder = purpose === 'avatar' ? 'avatars' : 'attachments';
  return `${folder}/${userId}/${id}-${safe}`;
}

export async function createPresignedUploadUrl(
  objectKey: string,
  contentType: string,
  sizeBytes: number,
  expiresIn = PRESIGN_EXPIRES_IN_SECONDS,
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: objectKey,
    ContentType: contentType,
    ContentLength: sizeBytes,
  });
  return getSignedUrl(s3PublicClient, command, { expiresIn });
}

export async function createPresignedDownloadUrl(
  objectKey: string,
  expiresIn = PRESIGN_EXPIRES_IN_SECONDS,
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: objectKey,
  });
  return getSignedUrl(s3PublicClient, command, { expiresIn });
}
