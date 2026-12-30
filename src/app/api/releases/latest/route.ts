import { NextResponse } from "next/server";
import { buildReleaseDownloadResponse, getActiveApk } from "@/lib/releases";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const activeApk = await getActiveApk();
    if (!activeApk) {
      return NextResponse.json(
        { error: "No active Android APK release is currently published." },
        { status: 404 }
      );
    }

    return buildReleaseDownloadResponse(activeApk, { isLatestEndpoint: true });
  } catch (err) {
    console.error("[buenostream] /api/releases/latest error:", err);
    return NextResponse.json(
      { error: "Failed to resolve latest APK release." },
      { status: 500 }
    );
  }
}
