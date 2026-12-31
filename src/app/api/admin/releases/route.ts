import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { ensureSeeded } from "@/db/ensure-seed";
import { releases } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { getEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const runtimeEnv = getEnv();
  await ensureSeeded();

  const items = await db
    .select()
    .from(releases)
    .orderBy(desc(releases.isActiveApk), desc(releases.publishedAt));

  return NextResponse.json({
    releases: items,
    storageMode: runtimeEnv.isS3Configured ? "s3" : "db",
    maxUploadSizeMb: runtimeEnv.MAX_UPLOAD_SIZE_MB,
  });
}
