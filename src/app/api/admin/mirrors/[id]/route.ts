import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { mirrors } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";

const patchMirrorSchema = z.object({
  label: z.string().min(1).max(120).optional(),
  baseUrl: z.string().url().optional(),
  apkUrl: z.string().url().nullable().or(z.literal("")).optional(),
  region: z.string().min(1).max(80).optional(),
  priority: z.number().int().min(1).max(999).optional(),
  isActive: z.boolean().optional(),
  isPrimary: z.boolean().optional(),
  notes: z.string().max(500).optional(),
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
    const parsed = patchMirrorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid mirror update payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await db.transaction(async (tx) => {
      if (d.isPrimary) {
        await tx
          .update(mirrors)
          .set({ isPrimary: false, updatedAt: new Date() })
          .where(eq(mirrors.isPrimary, true));
      }

      const [row] = await tx
        .update(mirrors)
        .set({
          ...(d.label !== undefined ? { label: d.label.trim() } : {}),
          ...(d.baseUrl !== undefined
            ? { baseUrl: d.baseUrl.trim().replace(/\/+$/, "") }
            : {}),
          ...(d.apkUrl !== undefined
            ? { apkUrl: d.apkUrl ? d.apkUrl.trim() : null }
            : {}),
          ...(d.region !== undefined ? { region: d.region.trim() } : {}),
          ...(d.priority !== undefined ? { priority: d.priority } : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
          ...(d.isPrimary !== undefined ? { isPrimary: d.isPrimary } : {}),
          ...(d.notes !== undefined ? { notes: d.notes.trim() } : {}),
          updatedAt: new Date(),
        })
        .where(eq(mirrors.id, id))
        .returning();

      return row;
    });

    if (!updated) {
      return NextResponse.json({ error: "Mirror not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, mirror: updated });
  } catch (err) {
    console.error("[buenostream] PATCH /api/admin/mirrors/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update mirror." },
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
    const deleted = await db
      .delete(mirrors)
      .where(eq(mirrors.id, id))
      .returning();

    if (deleted.length === 0) {
      return NextResponse.json({ error: "Mirror not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[buenostream] DELETE /api/admin/mirrors/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete mirror." },
      { status: 500 }
    );
  }
}
