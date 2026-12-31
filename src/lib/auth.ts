import crypto from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { adminSessions, adminUsers } from "@/db/schema";
import { getEnv } from "@/lib/env";

const SESSION_COOKIE_NAME = "buenostream_admin_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getEnv().SESSION_SECRET)
    .update(rawToken)
    .digest("hex");
}

function signCookieValue(rawToken: string): string {
  const sig = crypto
    .createHmac("sha256", getEnv().SESSION_SECRET)
    .update(rawToken)
    .digest("hex");
  return `${rawToken}.${sig}`;
}

function verifyCookieValue(cookieVal: string): string | null {
  const parts = cookieVal.split(".");
  if (parts.length !== 2) return null;
  const [rawToken, sig] = parts;
  if (!rawToken || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", getEnv().SESSION_SECRET)
    .update(rawToken)
    .digest("hex");
  const a = Buffer.from(sig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  return rawToken;
}

export async function ensureAdminUserExists() {
  const runtimeEnv = getEnv();
  const existing = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.email, runtimeEnv.ADMIN_EMAIL.toLowerCase()))
    .limit(1);

  if (existing.length > 0) return existing[0];

  const [created] = await db
    .insert(adminUsers)
    .values({
      email: runtimeEnv.ADMIN_EMAIL.toLowerCase(),
      passwordHash: hashPassword(runtimeEnv.ADMIN_PASSWORD),
      name: "BuenoStream Admin",
    })
    .returning();

  return created;
}

export async function createAdminSession(adminId: string) {
  const runtimeEnv = getEnv();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(adminSessions).values({
    adminId,
    tokenHash,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, signCookieValue(rawToken), {
    httpOnly: true,
    sameSite: "lax",
    secure: runtimeEnv.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function getAdminSession() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(SESSION_COOKIE_NAME);
  if (!cookie?.value) return null;

  const rawToken = verifyCookieValue(cookie.value);
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: adminSessions.id,
      expiresAt: adminSessions.expiresAt,
      adminId: adminUsers.id,
      email: adminUsers.email,
      name: adminUsers.name,
    })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminSessions.adminId, adminUsers.id))
    .where(and(eq(adminSessions.tokenHash, tokenHash), gt(adminSessions.expiresAt, now)))
    .limit(1);

  return rows[0] ?? null;
}

export async function destroyAdminSession() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(SESSION_COOKIE_NAME);
  if (cookie?.value) {
    const rawToken = verifyCookieValue(cookie.value);
    if (rawToken) {
      await db
        .delete(adminSessions)
        .where(eq(adminSessions.tokenHash, hashToken(rawToken)));
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}
