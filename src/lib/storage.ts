import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { releaseBlobs } from "@/db/schema";
import { env } from "@/lib/env";

const ALLOWED_EXTENSIONS = new Set([
  ".apk",
  ".zip",
  ".gz",
  ".tar",
  ".json",
  ".m3u",
  ".m3u8",
  ".xml",
  ".patch",
  ".bin",
  ".pdf",
  ".mp4",
  ".mkv",
  ".ts",
]);

let s3ClientInstance: S3Client | null = null;

function getS3Client(): S3Client {
  if (!env.isS3Configured) {
    throw new Error("S3 object storage is not configured");
  }
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: env.S3_REGION || "auto",
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(env.S3_ENDPOINT),
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      },
    });
  }
  return s3ClientInstance;
}

export function sanitizeFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? "release.bin";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-");
  return cleaned || "release.bin";
}

export function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx === -1) return "";
  return fileName.slice(idx).toLowerCase();
}

export function validateReleaseFile(fileName: string, size: number): {
  ok: boolean;
  error?: string;
  contentType: string;
} {
  const ext = getFileExtension(fileName);
  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported file extension "${ext || "(none)"}". Allowed: ${Array.from(
        ALLOWED_EXTENSIONS
      ).join(", ")}`,
      contentType: "application/octet-stream",
    };
  }

  if (size <= 0) {
    return {
      ok: false,
      error: "Uploaded file is empty.",
      contentType: "application/octet-stream",
    };
  }

  if (size > env.maxUploadBytes) {
    return {
      ok: false,
      error: `File exceeds maximum allowed size of ${env.MAX_UPLOAD_SIZE_MB} MB.`,
      contentType: "application/octet-stream",
    };
  }

  const contentTypeMap: Record<string, string> = {
    ".apk": "application/vnd.android.package-archive",
    ".zip": "application/zip",
    ".gz": "application/gzip",
    ".tar": "application/x-tar",
    ".json": "application/json",
    ".m3u": "audio/x-mpegurl",
    ".m3u8": "application/vnd.apple.mpegurl",
    ".xml": "application/xml",
    ".pdf": "application/pdf",
    ".mp4": "video/mp4",
    ".mkv": "video/x-matroska",
    ".ts": "video/mp2t",
  };

  return {
    ok: true,
    contentType: contentTypeMap[ext] ?? "application/octet-stream",
  };
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function uploadReleaseBinary(params: {
  releaseId: string;
  category: string;
  fileName: string;
  contentType: string;
  buffer: Buffer;
}): Promise<{
  storageProvider: "s3" | "db";
  storageKey: string;
  storageUrl: string | null;
}> {
  const safeName = sanitizeFileName(params.fileName);
  const storageKey = `releases/${params.category}/${params.releaseId}-${safeName}`;

  if (env.isS3Configured) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET!,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.contentType,
        ContentDisposition: `attachment; filename="${safeName}"`,
        Metadata: {
          "release-id": params.releaseId,
          category: params.category,
        },
      })
    );

    const publicBase = env.S3_PUBLIC_BASE_URL?.replace(/\/+$/, "");
    const storageUrl = publicBase ? `${publicBase}/${storageKey}` : null;

    return {
      storageProvider: "s3",
      storageKey,
      storageUrl,
    };
  }

  // Fallback when S3 env vars are absent: store binary in PostgreSQL (never container filesystem)
  await db.insert(releaseBlobs).values({
    releaseId: params.releaseId,
    data: params.buffer,
  });

  return {
    storageProvider: "db",
    storageKey,
    storageUrl: null,
  };
}

export async function readReleaseBinary(params: {
  releaseId: string;
  storageProvider: string;
  storageKey: string;
}): Promise<Buffer | null> {
  if (params.storageProvider === "s3" && env.isS3Configured) {
    const client = getS3Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: env.S3_BUCKET!,
        Key: params.storageKey,
      })
    );
    if (!res.Body) return null;
    const bytes = await res.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  const rows = await db
    .select({ data: releaseBlobs.data })
    .from(releaseBlobs)
    .where(eq(releaseBlobs.releaseId, params.releaseId))
    .limit(1);

  return rows[0]?.data ?? null;
}

export async function deleteReleaseBinary(params: {
  releaseId: string;
  storageProvider: string;
  storageKey: string;
}) {
  if (params.storageProvider === "s3" && env.isS3Configured) {
    try {
      const client = getS3Client();
      await client.send(
        new DeleteObjectCommand({
          Bucket: env.S3_BUCKET!,
          Key: params.storageKey,
        })
      );
    } catch (err) {
      console.error("[buenostream] Failed to delete S3 object:", err);
    }
    return;
  }

  await db.delete(releaseBlobs).where(eq(releaseBlobs.releaseId, params.releaseId));
}
