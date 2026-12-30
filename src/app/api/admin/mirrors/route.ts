import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { ensureSeeded } from "@/db/ensure-seed";
import { mirrors } from "@/db/schema";
import { getAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const createMirrorSchema = z.object({
  label: z.string().min(1).max(120),
  baseUrl: z.string().url(),
  apkUrl: z.string().url().nullable().or(z.literal("")).optional(),
  region: z.string().min(1).max(80).default("Global"),
  priority: z.number().int().min(1).max(999).default(10),
  isActive: z.boolean().default(true),
  isPrimary: z.boolean().default(false),
  notes: z.string().max(500).default(""),
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureSeeded();
  const list = await db
    .select()
    .from(mirrors)
    .orderBy(desc(mirrors.isPrimary), asc(mirrors.priority), asc(mirrors.createdAt));

  return NextResponse.json({ mirrors: list });
}

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = createMirrorSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid mirror fields.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const created = await db.transaction(async (tx) => {
      if (d.isPrimary) {
        await tx
          .update(mirrors)
          .set({ isPrimary: false, updatedAt: new Date() })
          .where(eq(mirrors.isPrimary, true));
      }

      const [row] = await tx
        .insert(mirrors)
        .values({
          label: d.label.trim(),
          baseUrl: d.baseUrl.trim().replace(/\/+$/, ""),
          apkUrl: d.apkUrl ? d.apkUrl.trim() : null,
          region: d.region.trim(),
          priority: d.priority,
          isActive: d.isActive,
          isPrimary: d.isPrimary,
          notes: d.notes.trim(),
        })
        .returning();

      return row;
    });

    return NextResponse.json({ ok: true, mirror: created }, { status: 201 });
  } catch (err) {
    console.error("[buenostream] POST /api/admin/mirrors error:", err);
    return NextResponse.json(
      { error: "Failed to create mirror." },
      { status: 500 }
    );
  }
}
