import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export type UploadableImageInput = {
  fileName: string;
  mimeType: string;
  byteSize: number;
  buffer: Buffer;
};

export type StoredAttemptImage = {
  fileName: string;
  storageKey: string;
  publicUrl: string;
  mimeType: string;
  byteSize: number;
};

const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Map<string, string>([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "-").toLowerCase();
}

function resolvePublicUploadsDir() {
  return path.join(process.cwd(), "public", "uploads", "attempts");
}

export function validateAttemptImage(file: UploadableImageInput) {
  if (!ALLOWED_IMAGE_TYPES.has(file.mimeType)) {
    throw new Error("UNSUPPORTED_IMAGE_TYPE");
  }

  if (file.byteSize > MAX_IMAGE_BYTES) {
    throw new Error("IMAGE_TOO_LARGE");
  }
}

export async function persistAttemptImages(input: {
  attemptId: string;
  studentId: string;
  files: UploadableImageInput[];
}) {
  const savedFiles: StoredAttemptImage[] = [];

  if (input.files.length === 0) {
    return savedFiles;
  }

  const baseDir = resolvePublicUploadsDir();
  await mkdir(baseDir, { recursive: true });

  for (const file of input.files.slice(0, 3)) {
    validateAttemptImage(file);

    const extension = ALLOWED_IMAGE_TYPES.get(file.mimeType) ?? ".bin";
    const safeName = sanitizeFileName(file.fileName);
    const fileName = `${input.attemptId}-${randomUUID()}-${safeName || "attachment"}${extension}`;
    const relativePath = path.posix.join(
      "uploads",
      "attempts",
      input.studentId,
      fileName,
    );
    const absolutePath = path.join(process.cwd(), "public", relativePath);

    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, file.buffer);

    savedFiles.push({
      fileName: file.fileName,
      storageKey: relativePath,
      publicUrl: `/${relativePath.replaceAll("\\", "/")}`,
      mimeType: file.mimeType,
      byteSize: file.byteSize,
    });
  }

  return savedFiles;
}

export async function deleteStoredAttemptImages(storageKeys: string[]) {
  await Promise.all(
    storageKeys.map(async (storageKey) => {
      const absolutePath = path.join(process.cwd(), "public", storageKey);

      try {
        await unlink(absolutePath);
      } catch {
        // Ignore cleanup failures for already-removed files.
      }
    }),
  );
}
