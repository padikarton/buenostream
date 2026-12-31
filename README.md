# buenostream

Public live country TV directory, cinema HLS player, companion Android APK distribution portal, and protected admin release console built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **PostgreSQL**, and **Drizzle ORM**.

## Access Model

- **100% Public Visitor Experience**: No login or account is ever required to browse countries, watch live TV channels, inspect SHA-256 checksums, view the release catalog (`/download`), or download the Android APK (`/download/latest.apk` & `/api/releases/latest`).
- **Protected Admin Console**: Only `/admin` and `/api/admin/*` management & upload endpoints require an authenticated admin session.

## Core Endpoints

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Country TV directory, search/category filters, cinema HLS player, and APK download banner |
| `/download` | Public | Latest signed APK spotlight, SHA-256 verification, backup mirror link, and release catalog |
| `/download/latest.apk` | Public | 302-redirects to active S3/R2 APK URL (or streams binary) with `application/vnd.android.package-archive` |
| `/api/releases/latest` | Public | Programmatic latest active APK redirect/download with `Cache-Control` headers |
| `/api/releases/[id]/download` | Public | Download any visible release by ID or slug and increment download count |
| `/api/channels` | Public | Server-cached `iptv-org` channel directory with country, category, search, and HTTPS filters |
| `/api/countries` | Public | Countries & categories metadata with channel counts |
| `/api/mirrors` | Public | Companion Android app failover domain & latest APK JSON config |
| `/api/health` | Public | PostgreSQL connectivity healthcheck for Render |
| `/admin` | Admin | Protected dashboard for multipart S3/R2 uploads, atomic Active APK swaps, visibility, archiving & mirrors |

## Local Development

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `SESSION_SECRET`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Push the Drizzle schema to PostgreSQL:
   ```bash
   npx drizzle-kit push
   ```
4. Run the seed script (optional — the app also auto-seeds idempotently on first boot if empty):
   ```bash
   npx tsx src/db/seed.ts
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```

## Object Storage (Cloudflare R2 / AWS S3)

In production on Render, container filesystems are ephemeral. Configure all required S3-compatible object storage environment variables before publishing releases. Uploads are streamed to a temporary file and then uploaded to Cloudflare R2 or AWS S3; production publishing is disabled unless object storage is configured. PostgreSQL `bytea` remains readable for legacy releases and is used only as a development fallback. Synthetic sample releases (including the 213-byte placeholder APK) are seeded only in non-production environments.

- `S3_ENDPOINT`: e.g., `https://<account-id>.r2.cloudflarestorage.com` (omit for standard AWS S3)
- `S3_REGION`: `auto` for Cloudflare R2 or your AWS region (e.g., `us-east-1`)
- `S3_BUCKET`: bucket name (e.g., `buenostream-releases`)
- `S3_ACCESS_KEY_ID` & `S3_SECRET_ACCESS_KEY`
- `S3_PUBLIC_BASE_URL`: public CDN/custom domain URL for fast 302 redirects (e.g., `https://cdn.buenostream.tv`)

## Deploying on Render

1. Push this repository to GitHub or GitLab.
2. In Render, click **New + → Blueprint** and select the repo (uses `render.yaml`), **or** manually create:
   - A **PostgreSQL** database (`buenostream-db`).
   - A **Web Service** (`buenostream`) with:
     - **Build Command**: `npm install && npx drizzle-kit push --force && npm run build`
     - **Start Command**: `npm run start`
     - **Health Check Path**: `/api/health`
3. Set the secret environment variables in Render (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`, `BACKUP_APK_URL`, and your `S3_*` credentials).
4. Visit `/admin` to sign in, upload your signed Android APK, and atomically promote it as the active `/download/latest.apk` release.
