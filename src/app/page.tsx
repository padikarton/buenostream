import { TvDirectoryClient } from "@/components/TvDirectoryClient";
import { getIptvDirectory, queryChannels } from "@/lib/iptv";
import { getActiveApk, getPrimaryBackupApkUrl } from "@/lib/releases";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; country?: string }>;
}) {
  const sp = await searchParams;
  const initialQuery = sp.q?.trim() ?? "";
  const initialCountry = sp.country?.trim().toUpperCase() || "ALL";

  const [dir, channelPage, activeApk] = await Promise.all([
    getIptvDirectory(),
    queryChannels({
      q: initialQuery,
      country: initialCountry,
      httpsOnly: true,
      page: 1,
      limit: 24,
    }),
    getActiveApk(),
  ]);

  const backupApkUrl = await getPrimaryBackupApkUrl(activeApk);

  return (
    <TvDirectoryClient
      initialChannels={channelPage.channels}
      initialTotal={channelPage.total}
      initialTotalPages={channelPage.totalPages}
      initialSource={channelPage.source}
      countries={dir.countries}
      categories={dir.categories}
      activeApk={
        activeApk
          ? {
              id: activeApk.id,
              title: activeApk.title,
              version: activeApk.version,
              versionCode: activeApk.versionCode,
              fileName: activeApk.fileName,
              fileSize: activeApk.fileSize,
              sha256: activeApk.sha256,
              downloadCount: activeApk.downloadCount,
              mirrorUrl: activeApk.mirrorUrl,
            }
          : null
      }
      backupApkUrl={backupApkUrl}
      initialQuery={initialQuery}
      initialCountry={initialCountry}
    />
  );
}
