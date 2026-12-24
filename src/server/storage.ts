import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { env } from '@/config/env';
import { AppError, notFound } from '@/lib/errors';

const ROOT = path.join(process.cwd(), 'storage');
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const r2 = () =>
  new S3Client({
    region: 'auto',
    endpoint: `https://${env().R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env().R2_ACCESS_KEY_ID!, secretAccessKey: env().R2_SECRET_ACCESS_KEY! },
  });

function localPath(key: string) {
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw notFound('File');
  return full;
}

/** Private objects (receipts) are only ever served through the authorised API. */
export const fileUrl = (key: string) =>
  env().r2Configured && !key.startsWith('private/') ? `${env().R2_PUBLIC_URL}/${key}` : `/api/v1/files/${key}`;

/** Validates by file contents, not by name or declared type, and re-encodes images to strip anything else. */
export async function saveUpload(file: File, kind: 'image' | 'receipt'): Promise<{ key: string; url: string }> {
  if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) throw new AppError('File must be between 1 byte and 5 MB', 413, 'FILE_SIZE');
  let data: Buffer = Buffer.from(await file.arrayBuffer());
  let extension: string;
  let contentType: string;

  if (kind === 'receipt' && data.subarray(0, 5).toString() === '%PDF-') {
    extension = 'pdf';
    contentType = 'application/pdf';
  } else {
    try {
      const meta = await sharp(data).metadata();
      if (!['jpeg', 'png', 'webp', 'avif'].includes(meta.format ?? '')) throw new Error('format');
      data = await sharp(data).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    } catch {
      throw new AppError('Upload a JPEG, PNG, WebP or AVIF image', 415, 'FILE_TYPE');
    }
    extension = 'webp';
    contentType = 'image/webp';
  }

  const key = `${kind === 'receipt' ? 'private/receipts' : 'images'}/${randomUUID()}.${extension}`;
  if (env().r2Configured) {
    await r2().send(new PutObjectCommand({ Bucket: env().R2_BUCKET_NAME, Key: key, Body: data, ContentType: contentType }));
  } else {
    await mkdir(path.dirname(localPath(key)), { recursive: true });
    await writeFile(localPath(key), data);
  }
  return { key, url: fileUrl(key) };
}

export async function readStored(key: string): Promise<{ data: Uint8Array; contentType: string }> {
  const contentType = key.endsWith('.pdf') ? 'application/pdf' : 'image/webp';
  try {
    if (env().r2Configured) {
      const res = await r2().send(new GetObjectCommand({ Bucket: env().R2_BUCKET_NAME, Key: key }));
      return { data: await res.Body!.transformToByteArray(), contentType };
    }
    return { data: new Uint8Array(await readFile(localPath(key))), contentType };
  } catch {
    throw notFound('File');
  }
}

export async function deleteStored(key: string | null) {
  if (!key) return;
  if (env().r2Configured) await r2().send(new DeleteObjectCommand({ Bucket: env().R2_BUCKET_NAME, Key: key }));
  else await rm(localPath(key), { force: true });
}
