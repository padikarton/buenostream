import { NextRequest, NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/ensure-seed";
import { releases } from "@/db/schema";
import { buildReleaseDownloadResponse } from "@/lib/releases";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const isUuid = UUID_REGEX.test(id);

    const rows = await db
      .select()
      .from(releases)
      .where(
        and(
          isUuid
            ? or(eq(releases.id, id), eq(releases.slug, id))
            : eq(releases.slug, id),
          eq(releases.isVisible, true),
          eq(releases.isArchived, false)
        )
      )
      .limit(1);

    const release = rows[0];
    if (!release) {
      return NextResponse.json({ error: "Release not found." }, { status: 404 });
    }

    return buildReleaseDownloadResponse(release);
  } catch (err) {
    console.error("[buenostream] /api/releases/[id]/download error:", err);
    return NextResponse.json(
      { error: "Failed to download release." },
      { status: 500 }
    );
  }
}
