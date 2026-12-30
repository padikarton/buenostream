import { NextResponse } from "next/server";
import { destroyAdminSession } from "@/lib/auth";

export async function POST() {
  try {
    await destroyAdminSession();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[buenostream] /api/admin/logout error:", err);
    return NextResponse.json({ error: "Logout failed." }, { status: 500 });
  }
}
