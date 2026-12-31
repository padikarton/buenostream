import crypto from "node:crypto";
import { count } from "drizzle-orm";
import { db } from "@/db";
import { mirrors, releaseBlobs, releases } from "@/db/schema";
import { ensureAdminUserExists } from "@/lib/auth";
import { getEnv } from "@/lib/env";

function createMinimalZipBuffer(fileName: string, contentText: string): Buffer {
  const nameBuf = Buffer.from(fileName, "utf8");
  const dataBuf = Buffer.from(contentText, "utf8");

  // CRC-32 calculation
  let crc = 0xffffffff;
  for (let i = 0; i < dataBuf.length; i++) {
    crc ^= dataBuf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  crc = (crc ^ 0xffffffff) >>> 0;

  // Local file header (30 bytes + nameLen)
  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
  localHeader.writeUInt16LE(20, 4); // Version needed
  localHeader.writeUInt16LE(0, 6); // Flags
  localHeader.writeUInt16LE(0, 8); // Compression: store
  localHeader.writeUInt16LE(0, 10); // Mod time
  localHeader.writeUInt16LE(0x5421, 12); // Mod date
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(dataBuf.length, 18);
  localHeader.writeUInt32LE(dataBuf.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  localHeader.writeUInt16LE(0, 28);
  nameBuf.copy(localHeader, 30);

  // Central directory header (46 bytes + nameLen)
  const centralHeader = Buffer.alloc(46 + nameBuf.length);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(0, 8);
  centralHeader.writeUInt16LE(0, 10);
  centralHeader.writeUInt16LE(0, 12);
  centralHeader.writeUInt16LE(0x5421, 14);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(dataBuf.length, 20);
  centralHeader.writeUInt32LE(dataBuf.length, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt16LE(0, 30);
  centralHeader.writeUInt16LE(0, 32);
  centralHeader.writeUInt16LE(0, 34);
  centralHeader.writeUInt16LE(0, 36);
  centralHeader.writeUInt32LE(0, 38);
  centralHeader.writeUInt32LE(0, 42);
  nameBuf.copy(centralHeader, 46);

  const centralOffset = localHeader.length + dataBuf.length;

  // End of central directory (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(centralHeader.length, 12);
  eocd.writeUInt32LE(centralOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([localHeader, dataBuf, centralHeader, eocd]);
}

const globalForSeed = globalThis as typeof globalThis & {
  __buenoSeeded?: boolean;
  __buenoSeedPromise?: Promise<void>;
};

async function runSeedInternal() {
  const runtimeEnv = getEnv();
  await ensureAdminUserExists();

  const [{ value: releaseCount }] = await db.select({ value: count() }).from(releases);
  const [{ value: mirrorCount }] = await db.select({ value: count() }).from(mirrors);

  if (releaseCount === 0 && runtimeEnv.NODE_ENV !== "production") {
    const backupApkUrl =
      runtimeEnv.BACKUP_APK_URL ?? "https://mirror.buenostream.tv/buenostream-latest.apk";

    const apkV240 = createMinimalZipBuffer(
      "AndroidManifest.xml",
      "BuenoStream Android Companion v2.4.0 (versionCode=240) - Signed Release Build"
    );
    const apkV232 = createMinimalZipBuffer(
      "AndroidManifest.xml",
      "BuenoStream Android Companion v2.3.2 (versionCode=232) - Legacy ARM64 Build"
    );
    const patchZip = createMinimalZipBuffer(
      "epg-patch.json",
      JSON.stringify(
        {
          patch: "2026.05",
          channelsUpdated: 1420,
          notes: "Updated Latin America, Europe & US XMLTV EPG mappings",
        },
        null,
        2
      )
    );
    const playlistM3u8 = Buffer.from(
      [
        "#EXTM3U",
        '#EXTINF:-1 tvg-id="France24English.fr" tvg-country="FR" group-title="News",France 24 English',
        "https://cdn.klowdtv.net/803B48A/n1.klowdtv.net/live1/france24_720p/playlist.m3u8",
        '#EXTINF:-1 tvg-id="DWEnglish.de" tvg-country="DE" group-title="News",DW English',
        "https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8",
        '#EXTINF:-1 tvg-id="NHKWorldJapan.jp" tvg-country="JP" group-title="News",NHK World Japan',
        "https://nhkwlive-ojp.akamaized.net/hls/live/2003459/nhkwlive-ojp-en/index.m3u8",
      ].join("\n"),
      "utf8"
    );

    const seedItems = [
      {
        title: "BuenoStream Android TV & Mobile APK",
        slug: "buenostream-v2-4-0-universal-apk",
        category: "apk",
        version: "2.4.0",
        versionCode: 240,
        fileName: "buenostream-v2.4.0-universal.apk",
        contentType: "application/vnd.android.package-archive",
        buffer: apkV240,
        mirrorUrl: backupApkUrl,
        releaseNotes:
          "Adaptive ExoPlayer HLS engine, automatic /api/mirrors domain failover, Android TV D-pad navigation, and hardware HEVC decoding.",
        isActiveApk: true,
        isVisible: true,
        isArchived: false,
        downloadCount: 14820,
        publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2),
      },
      {
        title: "BuenoStream Companion APK (ARM64 Legacy)",
        slug: "buenostream-v2-3-2-arm64-apk",
        category: "apk",
        version: "2.3.2",
        versionCode: 232,
        fileName: "buenostream-v2.3.2-arm64.apk",
        contentType: "application/vnd.android.package-archive",
        buffer: apkV232,
        mirrorUrl: "https://mirror.buenostream.tv/archive/buenostream-v2.3.2-arm64.apk",
        releaseNotes:
          "Previous stable build for Android 8.0–11 devices with older MediaCodec profiles.",
        isActiveApk: false,
        isVisible: true,
        isArchived: false,
        downloadCount: 4215,
        publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 18),
      },
      {
        title: "Global EPG & Channel Metadata Patch",
        slug: "buenostream-epg-patch-2026-05",
        category: "patch",
        version: "2026.05",
        versionCode: null,
        fileName: "buenostream-epg-patch-2026.05.zip",
        contentType: "application/zip",
        buffer: patchZip,
        mirrorUrl: "https://mirror.buenostream.tv/patches/epg-2026.05.zip",
        releaseNotes:
          "Offline XMLTV program guide patch and channel logo mapping bundle for low-bandwidth setups.",
        isActiveApk: false,
        isVisible: true,
        isArchived: false,
        downloadCount: 2910,
        publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5),
      },
      {
        title: "Curated International News M3U8 Pack",
        slug: "buenostream-news-playlist-1-2-0",
        category: "media",
        version: "1.2.0",
        versionCode: null,
        fileName: "buenostream-news-pack-v1.2.0.m3u8",
        contentType: "application/vnd.apple.mpegurl",
        buffer: playlistM3u8,
        mirrorUrl: null,
        releaseNotes:
          "Lightweight starter playlist of verified HTTPS 24/7 international news streams for VLC or Kodi.",
        isActiveApk: false,
        isVisible: true,
        isArchived: false,
        downloadCount: 1840,
        publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 9),
      },
    ];

    for (const item of seedItems) {
      const sha256 = crypto.createHash("sha256").update(item.buffer).digest("hex");
      const [inserted] = await db
        .insert(releases)
        .values({
          title: item.title,
          slug: item.slug,
          category: item.category,
          version: item.version,
          versionCode: item.versionCode,
          fileName: item.fileName,
          contentType: item.contentType,
          fileSize: item.buffer.length,
          sha256,
          storageProvider: "db",
          storageKey: `seed/${item.category}/${item.fileName}`,
          storageUrl: null,
          mirrorUrl: item.mirrorUrl,
          releaseNotes: item.releaseNotes,
          isActiveApk: item.isActiveApk,
          isVisible: item.isVisible,
          isArchived: item.isArchived,
          downloadCount: item.downloadCount,
          publishedAt: item.publishedAt,
          updatedAt: item.publishedAt,
        })
        .returning();

      await db.insert(releaseBlobs).values({
        releaseId: inserted.id,
        data: item.buffer,
      });
    }
  }

  if (mirrorCount === 0) {
    const appBase =
      runtimeEnv.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
      "https://buenostream.onrender.com";
    const backupApk =
      runtimeEnv.BACKUP_APK_URL ||
      "https://mirror.buenostream.tv/buenostream-latest.apk";

    await db.insert(mirrors).values([
      {
        label: "Primary Edge Origin",
        baseUrl: appBase,
        apkUrl: `${appBase}/download/latest.apk`,
        region: "Global (Render Edge)",
        priority: 1,
        isActive: true,
        isPrimary: true,
        notes: "Primary web, IPTV directory, and signed APK origin.",
      },
      {
        label: "Cloudflare R2 Fallback Mirror",
        baseUrl: "https://mirror.buenostream.tv",
        apkUrl: backupApk,
        region: "Global Anycast CDN",
        priority: 2,
        isActive: true,
        isPrimary: false,
        notes: "Independent CDN failover endpoint for companion Android app updates.",
      },
      {
        label: "EU Backup Gateway",
        baseUrl: "https://eu-backup.buenostream.tv",
        apkUrl: "https://eu-backup.buenostream.tv/buenostream-latest.apk",
        region: "Frankfurt (EU-Central)",
        priority: 3,
        isActive: true,
        isPrimary: false,
        notes: "Secondary regional mirror for European and LATAM failover.",
      },
    ]);
  }
}

export async function ensureSeeded(): Promise<void> {
  if (globalForSeed.__buenoSeeded) return;
  if (!globalForSeed.__buenoSeedPromise) {
    globalForSeed.__buenoSeedPromise = runSeedInternal()
      .then(() => {
        globalForSeed.__buenoSeeded = true;
      })
      .catch((err) => {
        console.error("[buenostream] Seed error:", err);
      })
      .finally(() => {
        globalForSeed.__buenoSeedPromise = undefined;
      });
  }
  await globalForSeed.__buenoSeedPromise;
}
