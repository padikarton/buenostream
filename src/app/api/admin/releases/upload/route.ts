import crypto from "node:crypto";
import Busboy from "busboy";
import { createWriteStream, createReadStream } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { releaseBlobs, releases } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  deleteReleaseBinary,
  sanitizeFileName,
  uploadReleaseBinary,
  validateReleaseFile,
} from "@/lib/storage";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

type StagedUpload = {
  fields: Record<string, string>;
  fileName: string;
  contentType: string;
  fileSize: number;
  sha256: string;
  tempPath: string;
};

class UploadRequestError extends Error {}

function toNodeReadable(stream: ReadableStream<Uint8Array>): Readable {
  return Readable.from(
    (async function* () {
      const reader = stream.getReader();
      let completed = false;
      try {
        while (true) {
          const result = await reader.read();
          if (result.done) {
            completed = true;
            return;
          }
          yield result.value;
        }
      } finally {
        if (!completed) {
          try {
            await reader.cancel();
          } catch (err) {
            console.error("[buenostream] Failed to cancel upload stream:", err);
          }
        }
        reader.releaseLock();
      }
    })()
  );
}

async function stageMultipartUpload(
  req: NextRequest,
  tempPath: string
): Promise<StagedUpload> {
  const contentType = req.headers.get("content-type");
  if (!contentType?.toLowerCase().startsWith("multipart/form-data;")) {
    throw new UploadRequestError("A multipart form upload is required.");
  }
  if (!req.body) {
    throw new UploadRequestError("The upload body is empty.");
  }

  const runtimeEnv = getEnv();
  const parser = Busboy({
    headers: { "content-type": contentType },
    limits: {
      fileSize: runtimeEnv.maxUploadBytes,
      files: 1,
      fields: 16,
      fieldSize: 64 * 1024,
    },
  });
  const fields: Record<string, string> = {};
  let fileName: string | null = null;
  let fileContentType: string | null = null;
  let fileSize = 0;
  let sha256: string | null = null;
  let fileTask: Promise<void> | null = null;
  let fileError: unknown;
  let fileCount = 0;
  let inputError: string | null = null;

  parser.on("field", (name, value, info) => {
    if (info.valueTruncated) inputError = "An upload field is too large.";
    fields[name] = value;
  });
  parser.on("fieldsLimit", () => {
    inputError = "Too many upload fields.";
  });
  parser.on("filesLimit", () => {
    inputError = "Only one file may be uploaded at a time.";
  });
  parser.on("file", (fieldName, file, info) => {
    fileCount += 1;
    if (fieldName !== "file" || fileCount > 1) {
      inputError = "Only one file may be uploaded at a time.";
      file.resume();
      return;
    }

    const safeName = sanitizeFileName(info.filename || "release.bin");
    const validation = validateReleaseFile(safeName, 1);
    if (!validation.ok) {
      inputError = validation.error ?? "Unsupported file.";
      file.resume();
      return;
    }

    const hash = crypto.createHash("sha256");
    const hashingStream = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        fileSize += chunk.length;
        hash.update(chunk);
        callback(null, chunk);
      },
    });

    fileName = safeName;
    fileContentType = validation.contentType;
    file.on("limit", () => {
      inputError = `File exceeds maximum allowed size of ${runtimeEnv.MAX_UPLOAD_SIZE_MB} MB.`;
    });
    fileTask = pipeline(
      file,
      hashingStream,
      createWriteStream(tempPath, { flags: "wx", mode: 0o600 })
    ).then(() => {
      if (file.truncated) {
        throw new UploadRequestError(
          `File exceeds maximum allowed size of ${runtimeEnv.MAX_UPLOAD_SIZE_MB} MB.`
        );
      }
      sha256 = hash.digest("hex");
    }).catch((err: unknown) => {
      fileError = err;
    });
  });

  let parserError: unknown;
  try {
    await pipeline(toNodeReadable(req.body), parser);
  } catch (err) {
    parserError = err;
  }
  if (fileTask) await fileTask;
  if (fileError !== undefined) throw fileError;
  if (parserError) {
    throw new UploadRequestError("The multipart upload could not be parsed.");
  }
  if (inputError) throw new UploadRequestError(inputError);
  if (!fileCount || !fileName || !fileContentType || !sha256) {
    throw new UploadRequestError("A file upload is required.");
  }

  const validation = validateReleaseFile(fileName, fileSize);
  if (!validation.ok) {
    throw new UploadRequestError(validation.error ?? "Invalid uploaded file.");
  }

  return {
    fields,
    fileName,
    contentType: fileContentType,
    fileSize,
    sha256,
    tempPath,
  };
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "release"}-${suffix}`;
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rate = checkRateLimit(`admin-upload:${ip}`, 20, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit exceeded. Please wait a moment." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  const runtimeEnv = getEnv();
  if (runtimeEnv.NODE_ENV === "production" && !runtimeEnv.isS3Configured) {
    return NextResponse.json(
      {
        error:
          "Release publishing is disabled until S3-compatible object storage is configured.",
      },
      { status: 503 }
    );
  }

  let tempDir: string | null = null;
  let releaseId: string | null = null;
  let uploadedStorage: {
    storageProvider: "s3";
    storageKey: string;
    storageUrl: string | null;
  } | null = null;

  try {
    tempDir = await mkdtemp(join(tmpdir(), "buenostream-upload-"));
    const staged = await stageMultipartUpload(req, join(tempDir, "release-upload"));
    const {
      fields,
      fileName,
      contentType,
      fileSize,
      sha256,
    } = staged;

    const title = String(fields.title ?? "").trim();
    const categoryRaw = String(fields.category ?? "apk").trim().toLowerCase();
    const category = ["apk", "patch", "media", "other"].includes(categoryRaw)
      ? categoryRaw
      : "other";
    const version = String(fields.version ?? "").trim();
    const versionCodeRaw = String(fields.versionCode ?? "").trim();
    const mirrorUrlRaw = String(fields.mirrorUrl ?? "").trim();
    const releaseNotes = String(fields.releaseNotes ?? "").trim();
    const setAsActiveApk =
      String(fields.setAsActiveApk ?? "false") === "true" &&
      category === "apk";
    const isVisible = String(fields.isVisible ?? "true") !== "false";

    if (!title || !version) {
      throw new UploadRequestError("Title and version are required.");
    }

    if (mirrorUrlRaw) {
      try {
        const parsedUrl = new URL(mirrorUrlRaw);
        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
          throw new UploadRequestError("Mirror URL must use http or https.");
        }
      } catch (err) {
        if (err instanceof UploadRequestError) throw err;
        throw new UploadRequestError("Mirror URL is not a valid URL.");
      }
    }

    const versionCode = versionCodeRaw ? parseInt(versionCodeRaw, 10) : null;
    const validVersionCode =
      versionCode !== null && Number.isFinite(versionCode) ? versionCode : null;
    const newReleaseId = crypto.randomUUID();
    releaseId = newReleaseId;

    let storage: {
      storageProvider: "s3" | "db";
      storageKey: string;
      storageUrl: string | null;
    };
    const legacyDevBlob =
      runtimeEnv.isS3Configured
        ? null
        : await readFile(/*turbopackIgnore: true*/ staged.tempPath);

    if (runtimeEnv.isS3Configured) {
      const s3Storage = await uploadReleaseBinary({
        releaseId: newReleaseId,
        fileName,
        contentType,
        body: createReadStream(/*turbopackIgnore: true*/ staged.tempPath),
        fileSize,
      });
      storage = s3Storage;
      uploadedStorage = s3Storage;
    } else {
      storage = {
        storageProvider: "db",
        storageKey: `releases/${newReleaseId}/${fileName}`,
        storageUrl: null,
      };
    }

    const created = await db.transaction(async (tx) => {
      if (setAsActiveApk) {
        await tx
          .update(releases)
          .set({ isActiveApk: false, updatedAt: new Date() })
          .where(eq(releases.isActiveApk, true));
      }

      const [row] = await tx
        .insert(releases)
        .values({
          id: newReleaseId,
          title,
          slug: slugify(`${title}-${version}`),
          category,
          version,
          versionCode: validVersionCode,
          fileName,
          contentType,
          fileSize,
          sha256,
          storageProvider: storage.storageProvider,
          storageKey: storage.storageKey,
          storageUrl: storage.storageUrl,
          mirrorUrl: mirrorUrlRaw || null,
          releaseNotes,
          isActiveApk: setAsActiveApk,
          isVisible,
          isArchived: false,
          downloadCount: 0,
          publishedAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      if (legacyDevBlob) {
        await tx.insert(releaseBlobs).values({
          releaseId: newReleaseId,
          data: legacyDevBlob,
        });
      }

      return row;
    });

    return NextResponse.json({ ok: true, release: created }, { status: 201 });
  } catch (err) {
    console.error("[buenostream] /api/admin/releases/upload error:", err);
    if (uploadedStorage && releaseId) {
      await deleteReleaseBinary({
        releaseId,
        storageProvider: uploadedStorage.storageProvider,
        storageKey: uploadedStorage.storageKey,
      });
    }
    return NextResponse.json(
      {
        error:
          err instanceof UploadRequestError
            ? err.message
            : "Failed to upload release.",
      },
      { status: err instanceof UploadRequestError ? 400 : 500 }
    );
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch((err) => {
        console.error("[buenostream] Failed to remove staged upload:", err);
      });
    }
  }
}
