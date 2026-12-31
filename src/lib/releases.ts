import { NextResponse } from "next/server";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { Readable } from "node:stream";
import { db } from "@/db";
import { ensureSeeded } from "@/db/ensure-seed";
import { mirrors, releases, type Mirror, type Release } from "@/db/schema";
import { getEnv } from "@/lib/env";
import {
  readLegacyReleaseBinary,
  readReleaseBinaryStream,
} from "@/lib/storage";

export async function getActiveApk(): Promise<Release | null> {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(releases)
    .where(
      and(
        eq(releases.isActiveApk, true),
        eq(releases.isVisible, true),
        eq(releases.isArchived, false)
      )
    )
    .orderBy(desc(releases.publishedAt))
    .limit(1);

  if (rows[0]) return rows[0];

  // Fallback to newest visible APK if none flagged active
  const fallback = await db
    .select()
    .from(releases)
    .where(
      and(
        eq(releases.category, "apk"),
        eq(releases.isVisible, true),
        eq(releases.isArchived, false)
      )
    )
    .orderBy(desc(releases.publishedAt))
    .limit(1);

  return fallback[0] ?? null;
}

export async function getPublicReleases(params?: {
  category?: string;
  q?: string;
}): Promise<Release[]> {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(releases)
    .where(and(eq(releases.isVisible, true), eq(releases.isArchived, false)))
    .orderBy(desc(releases.isActiveApk), desc(releases.publishedAt));

  let filtered = rows;
  if (params?.category && params.category !== "all") {
    filtered = filtered.filter((r) => r.category === params.category);
  }
  if (params?.q?.trim()) {
    const q = params.q.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.version.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q) ||
        r.releaseNotes.toLowerCase().includes(q)
    );
  }

  return filtered;
}

export async function getActiveMirrors(): Promise<Mirror[]> {
  await ensureSeeded();
  return db
    .select()
    .from(mirrors)
    .where(eq(mirrors.isActive, true))
    .orderBy(desc(mirrors.isPrimary), asc(mirrors.priority), asc(mirrors.createdAt));
}

export async function getPrimaryBackupApkUrl(activeApk: Release | null): Promise<string> {
  if (activeApk?.mirrorUrl) return activeApk.mirrorUrl;
  const activeMirrors = await getActiveMirrors();
  const backupMirror = activeMirrors.find((m) => !m.isPrimary && m.apkUrl);
  if (backupMirror?.apkUrl) return backupMirror.apkUrl;
  return getEnv().BACKUP_APK_URL || "https://mirror.buenostream.tv/buenostream-latest.apk";
}

function toWebReadableStream(stream: Readable): ReadableStream<Uint8Array> {
  const iterator = stream[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const result = await iterator.next();
        if (result.done) {
          controller.close();
        } else {
          controller.enqueue(
            result.value instanceof Uint8Array
              ? result.value
              : new TextEncoder().encode(result.value)
          );
        }
      } catch (err) {
        controller.error(err);
      }
    },
    async cancel() {
      stream.destroy();
      await iterator.return?.();
    },
  });
}

export async function buildReleaseDownloadResponse(
  release: Release,
  options?: { isLatestEndpoint?: boolean }
): Promise<NextResponse> {
  // Atomically increment download counter
  await db
    .update(releases)
    .set({
      downloadCount: sql`${releases.downloadCount} + 1`,
    })
    .where(eq(releases.id, release.id));

  const cacheHeader = options?.isLatestEndpoint
    ? "public, max-age=60, must-revalidate"
    : "public, max-age=300";

  // If release has a public S3/R2/CDN URL, 302-redirect directly to object storage
  if (release.storageUrl) {
    const res = NextResponse.redirect(release.storageUrl, 302);
    res.headers.set("Cache-Control", cacheHeader);
    res.headers.set("X-Release-Version", release.version);
    res.headers.set("X-Release-SHA256", release.sha256);
    return res;
  }

  const contentType =
    release.category === "apk" || release.fileName.toLowerCase().endsWith(".apk")
      ? "application/vnd.android.package-archive"
      : release.contentType || "application/octet-stream";

  const safeFilename = release.fileName.replace(/["\r\n]/g, "");
  const headers = {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${safeFilename}"`,
    "Cache-Control": cacheHeader,
    "X-Content-Type-Options": "nosniff",
    "X-Release-Version": release.version,
    "X-Release-SHA256": release.sha256,
  };

  if (release.storageProvider === "s3") {
    const stream = await readReleaseBinaryStream({
      storageProvider: release.storageProvider,
      storageKey: release.storageKey,
    });
    if (!stream) {
      return NextResponse.json(
        { error: "Release binary not found in storage." },
        { status: 404 }
      );
    }

    return new NextResponse(toWebReadableStream(stream), {
      status: 200,
      headers: {
        ...headers,
        "Content-Length": String(release.fileSize),
      },
    });
  }

  // PostgreSQL bytea remains readable for legacy releases but is not used for new uploads.
  const buffer = await readLegacyReleaseBinary(release.id);

  if (!buffer) {
    return NextResponse.json(
      { error: "Release binary not found in storage." },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...headers,
      "Content-Length": String(buffer.length),
    },
  });
}
