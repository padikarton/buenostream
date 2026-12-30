import { NextRequest, NextResponse } from "next/server";
import { getActiveApk, getPrimaryBackupApkUrl, getPublicReleases } from "@/lib/releases";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const category = req.nextUrl.searchParams.get("category") ?? undefined;
    const q = req.nextUrl.searchParams.get("q") ?? undefined;

    const [items, activeApk] = await Promise.all([
      getPublicReleases({ category, q }),
      getActiveApk(),
    ]);

    const backupApkUrl = await getPrimaryBackupApkUrl(activeApk);

    return NextResponse.json(
      {
        activeApk,
        backupApkUrl,
        releases: items,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    console.error("[buenostream] /api/releases error:", err);
    return NextResponse.json(
      { error: "Failed to load release catalog." },
      { status: 500 }
    );
  }
}
