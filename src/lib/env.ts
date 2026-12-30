import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z.string().min(16).optional(),
  ADMIN_EMAIL: z.string().email().default("admin@buenostream.tv"),
  ADMIN_PASSWORD: z.string().min(8).default("BuenasAdmin2026!"),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  BACKUP_APK_URL: z.string().url().optional(),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().positive().max(1024).default(250),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_BASE_URL: z.string().optional(),
});

function validateEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error(
      "[buenostream] Invalid environment configuration:",
      parsed.error.flatten().fieldErrors
    );
    throw new Error("Environment validation failed. Check server logs.");
  }

  const data = parsed.data;

  if (data.NODE_ENV === "production" && (!data.SESSION_SECRET || data.SESSION_SECRET.length < 32)) {
    console.warn(
      "[buenostream] Warning: SESSION_SECRET should be at least 32 characters in production."
    );
  }

  const sessionSecret =
    data.SESSION_SECRET ??
    "buenostream-dev-fallback-session-secret-not-for-production";

  const isS3Configured = Boolean(
    data.S3_BUCKET && data.S3_ACCESS_KEY_ID && data.S3_SECRET_ACCESS_KEY
  );

  return {
    ...data,
    SESSION_SECRET: sessionSecret,
    isS3Configured,
    maxUploadBytes: data.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
  };
}

export const env = validateEnv();
