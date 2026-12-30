import { NextRequest, NextResponse } from "next/server";
import { queryChannels } from "@/lib/iptv";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const country = sp.get("country") ?? undefined;
    const category = sp.get("category") ?? undefined;
    const q = sp.get("q") ?? undefined;
    const httpsOnly = sp.get("httpsOnly") === "true";
    const page = Number(sp.get("page") ?? "1") || 1;
    const limit = Number(sp.get("limit") ?? "24") || 24;

    const result = await queryChannels({
      country,
      category,
      q,
      httpsOnly,
      page,
      limit,
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
      },
    });
  } catch (err) {
    console.error("[buenostream] /api/channels error:", err);
    return NextResponse.json(
      { error: "Failed to load channel directory." },
      { status: 500 }
    );
  }
}
