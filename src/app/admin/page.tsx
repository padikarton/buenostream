import { asc, desc } from "drizzle-orm";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { db } from "@/db";
import { ensureSeeded } from "@/db/ensure-seed";
import { mirrors, releases } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const runtimeEnv = getEnv();
  const session = await getAdminSession();

  if (!session) {
    return (
      <AdminDashboardClient
        initialAdmin={null}
        initialReleases={[]}
        initialMirrors={[]}
        storageMode={runtimeEnv.isS3Configured ? "s3" : "db"}
        allowLegacyDbUploads={runtimeEnv.NODE_ENV !== "production"}
        maxUploadSizeMb={runtimeEnv.MAX_UPLOAD_SIZE_MB}
      />
    );
  }

  await ensureSeeded();

  const [allReleases, allMirrors] = await Promise.all([
    db
      .select()
      .from(releases)
      .orderBy(desc(releases.isActiveApk), desc(releases.publishedAt)),
    db
      .select()
      .from(mirrors)
      .orderBy(desc(mirrors.isPrimary), asc(mirrors.priority), asc(mirrors.createdAt)),
  ]);

  return (
    <AdminDashboardClient
      initialAdmin={{
        id: session.adminId,
        email: session.email,
        name: session.name,
      }}
      initialReleases={allReleases.map((r) => ({
        id: r.id,
        title: r.title,
        slug: r.slug,
        category: r.category,
        version: r.version,
        versionCode: r.versionCode,
        fileName: r.fileName,
        contentType: r.contentType,
        fileSize: r.fileSize,
        sha256: r.sha256,
        storageProvider: r.storageProvider,
        storageUrl: r.storageUrl,
        mirrorUrl: r.mirrorUrl,
        releaseNotes: r.releaseNotes,
        isActiveApk: r.isActiveApk,
        isVisible: r.isVisible,
        isArchived: r.isArchived,
        downloadCount: r.downloadCount,
        publishedAt: r.publishedAt.toISOString(),
      }))}
      initialMirrors={allMirrors.map((m) => ({
        id: m.id,
        label: m.label,
        baseUrl: m.baseUrl,
        apkUrl: m.apkUrl,
        region: m.region,
        priority: m.priority,
        isActive: m.isActive,
        isPrimary: m.isPrimary,
        notes: m.notes,
      }))}
      storageMode={runtimeEnv.isS3Configured ? "s3" : "db"}
      allowLegacyDbUploads={runtimeEnv.NODE_ENV !== "production"}
      maxUploadSizeMb={runtimeEnv.MAX_UPLOAD_SIZE_MB}
    />
  );
}
