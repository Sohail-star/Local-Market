import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const AD_UPLOAD_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const AD_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'advertisements');

export interface StoredAdImageResult {
  imageUrl: string;
  imageStorageKey: string;
  imageMimeType: string;
  imageSizeBytes: number;
}

function detectMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function resolveContainedPath(storageKey: string): string {
  // Strictly forbid path separators or traversal characters in storage keys
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(storageKey)) {
    throw new Error('Invalid advertisement image storage key.');
  }
  const resolved = path.resolve(AD_UPLOAD_DIR, storageKey);
  if (!resolved.startsWith(`${AD_UPLOAD_DIR}${path.sep}`)) {
    throw new Error('Resolved image path escaped advertisement upload directory.');
  }
  return resolved;
}

/**
 * Validates raw image bytes (MIME type, magic bytes, and size limit) and writes
 * the banner to server-side disk storage outside the database.
 */
export async function saveAdImageBuffer(
  buffer: Buffer,
  declaredMimeType?: string
): Promise<StoredAdImageResult> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Uploaded image file is empty.');
  }

  if (buffer.length > AD_UPLOAD_MAX_BYTES) {
    throw new Error('Banner image exceeds the 5 MB maximum file size limit.');
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || !ALLOWED_MIME_EXTENSIONS[detectedMime]) {
    throw new Error('Unsupported image format. Only valid JPG, PNG, and WEBP images are allowed.');
  }

  if (declaredMimeType) {
    const normalizedDeclared = declaredMimeType.trim().toLowerCase().replace('image/jpg', 'image/jpeg');
    if (normalizedDeclared && normalizedDeclared !== detectedMime) {
      throw new Error('Image file content does not match the declared file type.');
    }
  }

  const ext = ALLOWED_MIME_EXTENSIONS[detectedMime];
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const targetPath = resolveContainedPath(storageKey);

  await fs.mkdir(AD_UPLOAD_DIR, { recursive: true });
  await fs.writeFile(targetPath, buffer, { mode: 0o644 });

  return {
    imageUrl: `/uploads/advertisements/${storageKey}`,
    imageStorageKey: storageKey,
    imageMimeType: detectedMime,
    imageSizeBytes: buffer.length,
  };
}

/**
 * Decodes a base64 image payload (with or without data URL prefix) and stores it safely on disk.
 */
export async function saveAdImageFromBase64(
  rawData: string,
  declaredMimeType?: string
): Promise<StoredAdImageResult> {
  const trimmed = rawData.trim();
  let mimeFromHeader = declaredMimeType?.trim().toLowerCase();
  let base64Body = trimmed;

  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(trimmed);
  if (dataUrlMatch) {
    mimeFromHeader = dataUrlMatch[1].toLowerCase();
    base64Body = dataUrlMatch[2];
  }

  // Quick length guard before decoding (base64 is ~1.37x raw bytes)
  if (base64Body.length > Math.ceil(AD_UPLOAD_MAX_BYTES * 1.45)) {
    throw new Error('Banner image exceeds the 5 MB maximum file size limit.');
  }

  const buffer = Buffer.from(base64Body, 'base64');
  return saveAdImageBuffer(buffer, mimeFromHeader);
}

/**
 * Safely deletes a previously uploaded advertisement image from disk storage.
 */
export async function deleteAdImageFile(storageKey?: string | null): Promise<void> {
  if (!storageKey) {
    return;
  }
  try {
    const targetPath = resolveContainedPath(storageKey);
    await fs.unlink(targetPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      // Non-fatal cleanup error; swallow invalid keys safely
    }
  }
}
