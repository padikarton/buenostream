import { NextResponse } from "next/server";
import { getIptvDirectory } from "@/lib/iptv";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const dir = await getIptvDirectory();
    return NextResponse.json(
      {
        countries: dir.countries,
        categories: dir.categories,
        totalChannels: dir.channels.length,
        source: dir.source,
        fetchedAt: dir.fetchedAt,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=600, stale-while-revalidate=1200",
        },
      }
    );
  } catch (err) {
    console.error("[buenostream] /api/countries error:", err);
    return NextResponse.json(
      { error: "Failed to load countries directory." },
      { status: 500 }
    );
  }
}
