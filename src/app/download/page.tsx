import { DownloadCatalogClient } from "@/components/DownloadCatalogClient";
import {
  getActiveApk,
  getActiveMirrors,
  getPrimaryBackupApkUrl,
  getPublicReleases,
} from "@/lib/releases";

export const dynamic = "force-dynamic";

export default async function DownloadPage() {
  const [activeApk, releases, mirrors] = await Promise.all([
    getActiveApk(),
    getPublicReleases(),
    getActiveMirrors(),
  ]);

  const backupApkUrl = await getPrimaryBackupApkUrl(activeApk);

  const serializeRelease = (r: NonNullable<typeof activeApk>) => ({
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
    mirrorUrl: r.mirrorUrl,
    releaseNotes: r.releaseNotes,
    isActiveApk: r.isActiveApk,
    downloadCount: r.downloadCount,
    publishedAt: r.publishedAt.toISOString(),
  });

  return (
    <DownloadCatalogClient
      activeApk={activeApk ? serializeRelease(activeApk) : null}
      backupApkUrl={backupApkUrl}
      releases={releases.map(serializeRelease)}
      mirrors={mirrors.map((m) => ({
        id: m.id,
        label: m.label,
        baseUrl: m.baseUrl,
        apkUrl: m.apkUrl,
        region: m.region,
        isPrimary: m.isPrimary,
      }))}
    />
  );
}
