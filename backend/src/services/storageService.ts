import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';

export interface StoredFileResult {
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const DOCUMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function detectMimeByMagicBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  return null;
}

function extensionForMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'application/pdf':
      return '.pdf';
    default:
      return '.bin';
  }
}

export function sanitizeFileName(name: string): string {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

export async function storePrivateDocument(
  userId: string,
  file: Express.Multer.File,
  options: { allowPdf?: boolean } = {}
): Promise<StoredFileResult> {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }

  const allowedSet = options.allowPdf ? DOCUMENT_MIME_TYPES : IMAGE_MIME_TYPES;
  const normalizedClientMime = file.mimetype.toLowerCase();

  if (!allowedSet.has(normalizedClientMime)) {
    throw new Error(
      options.allowPdf
        ? 'Unsupported file type. Only JPEG, PNG, WEBP, or PDF files are allowed.'
        : 'Unsupported image type. Only JPEG, PNG, or WEBP images are allowed.'
    );
  }

  const detectedMime = detectMimeByMagicBytes(file.buffer);
  if (!detectedMime || !allowedSet.has(detectedMime)) {
    throw new Error('File content signature does not match an allowed document format.');
  }

  const safeUserFolder = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeUserFolder) {
    throw new Error('Invalid user storage identifier.');
  }

  const fileId = crypto.randomUUID();
  const ext = extensionForMime(detectedMime);
  const storageKey = path.posix.join(safeUserFolder, `${fileId}${ext}`);

  const resolvedPath = resolvePrivateStoragePath(storageKey);
  await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
  await fs.writeFile(resolvedPath, file.buffer, { mode: 0o600 });

  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

  return {
    storageKey,
    originalFileName: sanitizeFileName(file.originalname || `document${ext}`),
    mimeType: detectedMime,
    sizeBytes: file.buffer.length,
    sha256,
  };
}

export function resolvePrivateStoragePath(storageKey: string): string {
  const baseDir = path.resolve(env.privateStorageDir);
  const candidate = path.resolve(baseDir, storageKey);
  if (!candidate.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path access attempt.');
  }
  return candidate;
}

export async function readPrivateDocumentBuffer(storageKey: string): Promise<Buffer> {
  const fullPath = resolvePrivateStoragePath(storageKey);
  return fs.readFile(fullPath);
}

export async function deletePrivateDocument(storageKey: string): Promise<void> {
  try {
    const fullPath = resolvePrivateStoragePath(storageKey);
    await fs.unlink(fullPath);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'ENOENT') {
      throw err;
    }
  }
}

export async function cleanupStoredFiles(storageKeys: string[]): Promise<void> {
  await Promise.all(storageKeys.map((key) => deletePrivateDocument(key).catch(() => undefined)));
}
