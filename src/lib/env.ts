import { z } from "zod";

const trimmedOptionalString = z.preprocess(
  (value) => (typeof value === "string" ? value.trim() : value),
  z.string().optional()
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z.string().min(16).optional(),
  ADMIN_EMAIL: z.string().email().default("admin@buenostream.tv"),
  ADMIN_PASSWORD: z.string().min(8).default("BuenasAdmin2026!"),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  BACKUP_APK_URL: z.string().url().optional(),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().positive().max(1024).default(250),
  S3_ENDPOINT: trimmedOptionalString,
  S3_REGION: trimmedOptionalString,
  S3_BUCKET: trimmedOptionalString,
  S3_ACCESS_KEY_ID: trimmedOptionalString,
  S3_SECRET_ACCESS_KEY: trimmedOptionalString,
  S3_PUBLIC_BASE_URL: trimmedOptionalString,
  S3_PUBLIC_URL: trimmedOptionalString,
  S3_FORCE_PATH_STYLE: trimmedOptionalString,
});

let warnedAboutSessionSecret = false;

export function getEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error(
      "[buenostream] Invalid environment configuration:",
      parsed.error.flatten().fieldErrors
    );
    throw new Error("Environment validation failed. Check server logs.");
  }

  const data = parsed.data;
  const endpoint = data.S3_ENDPOINT || undefined;
  const publicBaseUrl =
    data.S3_PUBLIC_BASE_URL || data.S3_PUBLIC_URL || undefined;

  if (
    data.NODE_ENV === "production" &&
    (!data.SESSION_SECRET || data.SESSION_SECRET.length < 32) &&
    !warnedAboutSessionSecret
  ) {
    console.warn(
      "[buenostream] Warning: SESSION_SECRET should be at least 32 characters in production."
    );
    warnedAboutSessionSecret = true;
  }

  const sessionSecret =
    data.SESSION_SECRET ??
    "buenostream-dev-fallback-session-secret-not-for-production";
  const isS3Configured = Boolean(
    data.S3_BUCKET && data.S3_ACCESS_KEY_ID && data.S3_SECRET_ACCESS_KEY
  );
  const endpointRequiresPathStyle = Boolean(
    endpoint?.toLowerCase().includes("backblazeb2.com")
  );

  return {
    ...data,
    S3_ENDPOINT: endpoint,
    S3_REGION: data.S3_REGION || "auto",
    S3_PUBLIC_BASE_URL: publicBaseUrl,
    forcePathStyle:
      data.S3_FORCE_PATH_STYLE === "true" ||
      endpointRequiresPathStyle ||
      Boolean(endpoint),
    SESSION_SECRET: sessionSecret,
    isS3Configured,
    maxUploadBytes: data.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
  };
}
