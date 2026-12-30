import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { releases } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  computeSha256,
  deleteReleaseBinary,
  sanitizeFileName,
  uploadReleaseBinary,
  validateReleaseFile,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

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

  let releaseId: string | null = null;
  let uploadedStorage: {
    storageProvider: "s3" | "db";
    storageKey: string;
    storageUrl: string | null;
  } | null = null;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "A file upload is required." },
        { status: 400 }
      );
    }

    const title = String(formData.get("title") ?? "").trim();
    const categoryRaw = String(formData.get("category") ?? "apk").trim().toLowerCase();
    const category = ["apk", "patch", "media", "other"].includes(categoryRaw)
      ? categoryRaw
      : "other";
    const version = String(formData.get("version") ?? "").trim();
    const versionCodeRaw = String(formData.get("versionCode") ?? "").trim();
    const mirrorUrlRaw = String(formData.get("mirrorUrl") ?? "").trim();
    const releaseNotes = String(formData.get("releaseNotes") ?? "").trim();
    const setAsActiveApk =
      String(formData.get("setAsActiveApk") ?? "false") === "true" &&
      category === "apk";
    const isVisible = String(formData.get("isVisible") ?? "true") !== "false";

    if (!title || !version) {
      return NextResponse.json(
        { error: "Title and version are required." },
        { status: 400 }
      );
    }

    if (mirrorUrlRaw) {
      try {
        const parsedUrl = new URL(mirrorUrlRaw);
        if (!["http:", "https:"].includes(parsedUrl.protocol)) {
          return NextResponse.json(
            { error: "Mirror URL must use http or https." },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Mirror URL is not a valid URL." },
          { status: 400 }
        );
      }
    }

    const safeName = sanitizeFileName(file.name);
    const validation = validateReleaseFile(safeName, file.size);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const sha256 = computeSha256(buffer);
    releaseId = crypto.randomUUID();

    const versionCode = versionCodeRaw ? parseInt(versionCodeRaw, 10) : null;
    const validVersionCode =
      versionCode !== null && Number.isFinite(versionCode) ? versionCode : null;

    const slug = slugify(`${title}-${version}`);

    // Note: if storageProvider === 'db', releaseBlobs has FK -> releases.id,
    // so we insert metadata first or wrap cleanly; for S3 we can upload binary first.
    if (process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID) {
      uploadedStorage = await uploadReleaseBinary({
        releaseId,
        category,
        fileName: safeName,
        contentType: validation.contentType,
        buffer,
      });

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
            id: releaseId!,
            title,
            slug,
            category,
            version,
            versionCode: validVersionCode,
            fileName: safeName,
            contentType: validation.contentType,
            fileSize: buffer.length,
            sha256,
            storageProvider: uploadedStorage!.storageProvider,
            storageKey: uploadedStorage!.storageKey,
            storageUrl: uploadedStorage!.storageUrl,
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

        return row;
      });

      return NextResponse.json({ ok: true, release: created }, { status: 201 });
    }

    // DB blob fallback transaction
    const storageKey = `releases/${category}/${releaseId}-${safeName}`;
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
          id: releaseId!,
          title,
          slug,
          category,
          version,
          versionCode: validVersionCode,
          fileName: safeName,
          contentType: validation.contentType,
          fileSize: buffer.length,
          sha256,
          storageProvider: "db",
          storageKey,
          storageUrl: null,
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

      return row;
    });

    await uploadReleaseBinary({
      releaseId,
      category,
      fileName: safeName,
      contentType: validation.contentType,
      buffer,
    });

    return NextResponse.json({ ok: true, release: created }, { status: 201 });
  } catch (err) {
    console.error("[buenostream] /api/admin/releases/upload error:", err);
    if (releaseId && uploadedStorage) {
      await deleteReleaseBinary({
        releaseId,
        storageProvider: uploadedStorage.storageProvider,
        storageKey: uploadedStorage.storageKey,
      }).catch(() => {});
    }
    return NextResponse.json(
      { error: "Failed to upload release." },
      { status: 500 }
    );
  }
}
