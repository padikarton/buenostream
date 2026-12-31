import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { releases } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";
import { deleteReleaseBinary } from "@/lib/storage";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  version: z.string().min(1).max(64).optional(),
  versionCode: z.number().int().positive().nullable().optional(),
  mirrorUrl: z.string().url().nullable().or(z.literal("")).optional(),
  releaseNotes: z.string().max(4000).optional(),
  isVisible: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  setAsActiveApk: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid update payload.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existingRows = await db
      .select()
      .from(releases)
      .where(eq(releases.id, id))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Release not found." }, { status: 404 });
    }

    const data = parsed.data;
    const updated = await db.transaction(async (tx) => {
      if (data.setAsActiveApk) {
        if (existing.category !== "apk") {
          throw new Error("ONLY_APK_CAN_BE_ACTIVE");
        }
        await tx
          .update(releases)
          .set({ isActiveApk: false, updatedAt: new Date() })
          .where(eq(releases.isActiveApk, true));
      }

      const [row] = await tx
        .update(releases)
        .set({
          ...(data.title !== undefined ? { title: data.title.trim() } : {}),
          ...(data.version !== undefined ? { version: data.version.trim() } : {}),
          ...(data.versionCode !== undefined ? { versionCode: data.versionCode } : {}),
          ...(data.mirrorUrl !== undefined
            ? { mirrorUrl: data.mirrorUrl ? data.mirrorUrl.trim() : null }
            : {}),
          ...(data.releaseNotes !== undefined
            ? { releaseNotes: data.releaseNotes.trim() }
            : {}),
          ...(data.isVisible !== undefined ? { isVisible: data.isVisible } : {}),
          ...(data.isArchived !== undefined
            ? {
                isArchived: data.isArchived,
                ...(data.isArchived ? { isActiveApk: false } : {}),
              }
            : {}),
          ...(data.setAsActiveApk
            ? { isActiveApk: true, isVisible: true, isArchived: false }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(releases.id, id))
        .returning();

      return row;
    });

    return NextResponse.json({ ok: true, release: updated });
  } catch (err) {
    if (err instanceof Error && err.message === "ONLY_APK_CAN_BE_ACTIVE") {
      return NextResponse.json(
        { error: "Only releases in the APK category can be promoted to Active APK." },
        { status: 400 }
      );
    }
    console.error("[buenostream] PATCH /api/admin/releases/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update release." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const rows = await db
      .select()
      .from(releases)
      .where(eq(releases.id, id))
      .limit(1);

    const existing = rows[0];
    if (!existing) {
      return NextResponse.json({ error: "Release not found." }, { status: 404 });
    }

    await deleteReleaseBinary({
      releaseId: existing.id,
      storageProvider: existing.storageProvider,
      storageKey: existing.storageKey,
    });

    await db.delete(releases).where(eq(releases.id, id));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[buenostream] DELETE /api/admin/releases/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete release." },
      { status: 500 }
    );
  }
}
