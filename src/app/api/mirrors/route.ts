import { NextRequest, NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { getActiveApk, getActiveMirrors, getPrimaryBackupApkUrl } from "@/lib/releases";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const runtimeEnv = getEnv();
    const [activeMirrors, activeApk] = await Promise.all([
      getActiveMirrors(),
      getActiveApk(),
    ]);

    const origin =
      runtimeEnv.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") || req.nextUrl.origin;
    const backupApkUrl = await getPrimaryBackupApkUrl(activeApk);
    const primaryMirror = activeMirrors.find((m) => m.isPrimary) ?? activeMirrors[0];

    return NextResponse.json(
      {
        service: "buenostream",
        primaryDomain: primaryMirror?.baseUrl ?? origin,
        backupDomains: activeMirrors
          .filter((m) => !m.isPrimary)
          .map((m) => m.baseUrl),
        endpoints: {
          channels: "/api/channels",
          countries: "/api/countries",
          releases: "/api/releases",
          latestApk: "/api/releases/latest",
          directLatestApk: "/download/latest.apk",
        },
        latestApk: activeApk
          ? {
              id: activeApk.id,
              version: activeApk.version,
              versionCode: activeApk.versionCode,
              fileName: activeApk.fileName,
              fileSize: activeApk.fileSize,
              sha256: activeApk.sha256,
              downloadUrl: `${origin}/download/latest.apk`,
              apiRedirectUrl: `${origin}/api/releases/latest`,
              mirrorUrl: backupApkUrl,
              publishedAt: activeApk.publishedAt,
            }
          : null,
        mirrors: activeMirrors.map((m) => ({
          id: m.id,
          label: m.label,
          baseUrl: m.baseUrl,
          apkUrl: m.apkUrl,
          region: m.region,
          priority: m.priority,
          isPrimary: m.isPrimary,
          notes: m.notes,
        })),
        updatedAt: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (err) {
    console.error("[buenostream] /api/mirrors error:", err);
    return NextResponse.json(
      { error: "Failed to load mirror configuration." },
      { status: 500 }
    );
  }
}
