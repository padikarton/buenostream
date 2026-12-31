import { Upload } from "@aws-sdk/lib-storage";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { releaseBlobs } from "@/db/schema";
import { getEnv } from "@/lib/env";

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

type RuntimeEnv = ReturnType<typeof getEnv>;

let s3ClientInstance:
  | {
      endpoint: string | undefined;
      region: string;
      accessKeyId: string;
      secretAccessKey: string;
      forcePathStyle: boolean;
      client: S3Client;
    }
  | null = null;

function getS3Client(runtimeEnv: RuntimeEnv): S3Client {
  if (!runtimeEnv.isS3Configured) {
    throw new Error("S3 object storage is not configured");
  }

  const credentials = {
    accessKeyId: runtimeEnv.S3_ACCESS_KEY_ID!,
    secretAccessKey: runtimeEnv.S3_SECRET_ACCESS_KEY!,
  };
  const configChanged =
    !s3ClientInstance ||
    s3ClientInstance.endpoint !== runtimeEnv.S3_ENDPOINT ||
    s3ClientInstance.region !== runtimeEnv.S3_REGION ||
    s3ClientInstance.accessKeyId !== credentials.accessKeyId ||
    s3ClientInstance.secretAccessKey !== credentials.secretAccessKey ||
    s3ClientInstance.forcePathStyle !== runtimeEnv.forcePathStyle;

  if (configChanged) {
    s3ClientInstance = {
      endpoint: runtimeEnv.S3_ENDPOINT,
      region: runtimeEnv.S3_REGION,
      ...credentials,
      forcePathStyle: runtimeEnv.forcePathStyle,
      client: new S3Client({
        region: runtimeEnv.S3_REGION,
        endpoint: runtimeEnv.S3_ENDPOINT || undefined,
        forcePathStyle: runtimeEnv.forcePathStyle,
        credentials: {
          ...credentials,
        },
      }),
    };
  }
  if (!s3ClientInstance) {
    throw new Error("S3 client could not be initialized.");
  }
  return s3ClientInstance.client;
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
  const runtimeEnv = getEnv();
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

  if (size > runtimeEnv.maxUploadBytes) {
    return {
      ok: false,
      error: `File exceeds maximum allowed size of ${runtimeEnv.MAX_UPLOAD_SIZE_MB} MB.`,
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

export async function uploadReleaseBinary(params: {
  releaseId: string;
  fileName: string;
  contentType: string;
  body: Readable;
  fileSize: number;
}): Promise<{
  storageProvider: "s3";
  storageKey: string;
  storageUrl: string | null;
}> {
  const runtimeEnv = getEnv();
  if (!runtimeEnv.isS3Configured) {
    throw new Error("S3-compatible object storage is required to publish releases.");
  }

  const safeName = sanitizeFileName(params.fileName);
  const storageKey = `releases/${params.releaseId}/${safeName}`;
  const client = getS3Client(runtimeEnv);

  await new Upload({
    client,
    params: {
      Bucket: runtimeEnv.S3_BUCKET!,
      Key: storageKey,
      Body: params.body,
      ContentLength: params.fileSize,
      ContentType: params.contentType,
      ContentDisposition: `attachment; filename="${safeName}"`,
      Metadata: { "release-id": params.releaseId },
    },
    queueSize: 2,
    partSize: 5 * 1024 * 1024,
    leavePartsOnError: false,
  }).done();

  const publicBase = runtimeEnv.S3_PUBLIC_BASE_URL?.replace(/\/+$/, "");
  const storageUrl = publicBase ? `${publicBase}/${storageKey}` : null;
  return {
    storageProvider: "s3",
    storageKey,
    storageUrl,
  };
}

export async function readReleaseBinaryStream(params: {
  storageProvider: string;
  storageKey: string;
}): Promise<Readable | null> {
  if (params.storageProvider !== "s3") return null;
  const runtimeEnv = getEnv();
  if (!runtimeEnv.isS3Configured) {
    throw new Error("S3-compatible object storage is not configured.");
  }

  const res = await getS3Client(runtimeEnv).send(
    new GetObjectCommand({
      Bucket: runtimeEnv.S3_BUCKET!,
      Key: params.storageKey,
    })
  );
  if (!res.Body) return null;
  if (res.Body instanceof Readable) return res.Body;
  throw new Error("Object storage did not return a Node.js response stream.");
}

export async function readLegacyReleaseBinary(
  releaseId: string
): Promise<Buffer | null> {
  const rows = await db
    .select({ data: releaseBlobs.data })
    .from(releaseBlobs)
    .where(eq(releaseBlobs.releaseId, releaseId))
    .limit(1);

  return rows[0]?.data ?? null;
}

export async function deleteReleaseBinary(params: {
  releaseId: string;
  storageProvider: string;
  storageKey: string;
}) {
  if (params.storageProvider === "s3") {
    const runtimeEnv = getEnv();
    if (!runtimeEnv.isS3Configured) {
      throw new Error("S3-compatible object storage is not configured.");
    }
    try {
      const client = getS3Client(runtimeEnv);
      await client.send(
        new DeleteObjectCommand({
          Bucket: runtimeEnv.S3_BUCKET!,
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
