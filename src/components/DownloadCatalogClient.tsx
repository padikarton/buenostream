"use client";

import { useMemo, useState } from "react";
import {
  Archive,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Film,
  Package,
  Search,
  Server,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { formatBytes, formatDateShort, truncateSha256 } from "@/lib/format";

export interface PublicReleaseItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  version: string;
  versionCode: number | null;
  fileName: string;
  contentType: string;
  fileSize: number;
  sha256: string;
  mirrorUrl: string | null;
  releaseNotes: string;
  isActiveApk: boolean;
  downloadCount: number;
  publishedAt: string;
}

export interface PublicMirrorItem {
  id: string;
  label: string;
  baseUrl: string;
  apkUrl: string | null;
  region: string;
  isPrimary: boolean;
}

interface DownloadCatalogClientProps {
  activeApk: PublicReleaseItem | null;
  backupApkUrl: string;
  releases: PublicReleaseItem[];
  mirrors: PublicMirrorItem[];
}

function CategoryBadge({ category }: { category: string }) {
  const styles: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
    apk: {
      label: "Android APK",
      cls: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
      icon: <Smartphone className="h-3 w-3" />,
    },
    patch: {
      label: "Patch",
      cls: "border-cyan-500/30 bg-cyan-500/15 text-cyan-300",
      icon: <FileCode2 className="h-3 w-3" />,
    },
    media: {
      label: "Media / Playlist",
      cls: "border-violet-500/30 bg-violet-500/15 text-violet-300",
      icon: <Film className="h-3 w-3" />,
    },
    other: {
      label: "File",
      cls: "border-slate-500/30 bg-slate-500/15 text-slate-300",
      icon: <Package className="h-3 w-3" />,
    },
  };

  const meta = styles[category] ?? styles.other;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.cls}`}
    >
      {meta.icon}
      {meta.label}
    </span>
  );
}

export function DownloadCatalogClient({
  activeApk,
  backupApkUrl,
  releases,
  mirrors,
}: DownloadCatalogClientProps) {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredReleases = useMemo(() => {
    return releases.filter((r) => {
      if (selectedCategory !== "all" && r.category !== selectedCategory) {
        return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          r.title.toLowerCase().includes(q) ||
          r.version.toLowerCase().includes(q) ||
          r.fileName.toLowerCase().includes(q) ||
          r.releaseNotes.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [releases, selectedCategory, query]);

  const handleCopySha = async (id: string, sha256: string) => {
    try {
      await navigator.clipboard.writeText(sha256);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090f]">
      <Navbar activeApkVersion={activeApk?.version ?? null} />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-8 sm:px-6 space-y-10">
        {/* Spotlight Hero for Active APK */}
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#101829] via-[#0b101b] to-[#080b12] p-6 shadow-2xl sm:p-10">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

          <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Signed Official Release
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-slate-300">
                  Public Download • No Account Needed
                </span>
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {activeApk ? activeApk.title : "BuenoStream Android Companion APK"}
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                {activeApk?.releaseNotes ||
                  "Install the buenostream Android companion app for mobile, tablet, and Android TV with adaptive HLS playback and automatic mirror failover."}
              </p>

              {activeApk && (
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-300">
                  <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 font-mono">
                    Version: <strong className="text-white">v{activeApk.version}</strong>
                    {activeApk.versionCode ? ` (build ${activeApk.versionCode})` : ""}
                  </span>
                  <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 font-mono">
                    Size: <strong className="text-white">{formatBytes(activeApk.fileSize)}</strong>
                  </span>
                  <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 font-mono">
                    Published:{" "}
                    <strong className="text-white">
                      {formatDateShort(activeApk.publishedAt)}
                    </strong>
                  </span>
                  <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 font-mono">
                    Downloads:{" "}
                    <strong className="text-emerald-300">
                      {activeApk.downloadCount.toLocaleString()}
                    </strong>
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="/download/latest.apk"
                  className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-[0_0_32px_rgba(6,182,212,0.35)] transition hover:brightness-110 active:scale-[0.99]"
                >
                  <Download className="h-4 w-4 stroke-[2.5]" />
                  <span>Download Latest APK</span>
                  {activeApk && (
                    <span className="rounded-md bg-slate-950/15 px-2 py-0.5 font-mono text-xs">
                      v{activeApk.version}
                    </span>
                  )}
                </a>

                <a
                  href={backupApkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white transition hover:border-white/30 hover:bg-white/10"
                >
                  <ExternalLink className="h-4 w-4 text-cyan-400" />
                  <span>Mirror / Backup APK</span>
                </a>
              </div>
            </div>

            {/* Checksum & Verification Panel */}
            <div className="lg:col-span-5 space-y-4">
              {activeApk && (
                <div className="rounded-2xl border border-white/10 bg-[#070a11]/90 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      SHA-256 Integrity Checksum
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopySha("hero", activeApk.sha256)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      {copiedId === "hero" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy Full Hash</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="break-all rounded-xl border border-cyan-500/20 bg-black/50 p-3 font-mono text-xs leading-relaxed text-cyan-300">
                    {activeApk.sha256}
                  </div>

                  <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-[11px] text-slate-400">
                    <p className="font-semibold text-slate-300">Verify after download:</p>
                    <code className="mt-1 block font-mono text-[11px] text-slate-400">
                      sha256sum {activeApk.fileName}
                    </code>
                    <p className="mt-1.5 text-slate-500">
                      Served with{" "}
                      <span className="font-mono text-slate-300">
                        application/vnd.android.package-archive
                      </span>{" "}
                      via{" "}
                      <span className="font-mono text-slate-300">/api/releases/latest</span>.
                    </p>
                  </div>
                </div>
              )}

              {/* Active Mirrors Mini Card */}
              <div className="rounded-2xl border border-white/10 bg-[#070a11]/90 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <Server className="h-4 w-4 text-emerald-400" />
                    <span>Companion App Mirror Endpoints</span>
                  </div>
                  <a
                    href="/api/mirrors"
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-[11px] text-cyan-400 hover:underline"
                  >
                    GET /api/mirrors →
                  </a>
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {mirrors.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-slate-200">
                        {m.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {m.region}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Published Releases Catalog */}
        <section className="space-y-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-bold text-white">
                Published Releases & Files
              </h2>
              <p className="text-xs text-slate-400">
                Browse all official APKs, EPG patches, and starter media playlists.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter releases..."
                  className="h-9 w-full rounded-xl border border-white/10 bg-[#0d121d] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none sm:w-56"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto">
                {[
                  { id: "all", label: "All" },
                  { id: "apk", label: "APKs" },
                  { id: "patch", label: "Patches" },
                  { id: "media", label: "Media" },
                  { id: "other", label: "Other" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedCategory(tab.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      selectedCategory === tab.id
                        ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                        : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredReleases.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0c1019] py-14 text-center">
              <Archive className="h-8 w-8 text-slate-500" />
              <p className="mt-3 text-sm font-semibold text-white">
                No releases match your filter
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Try switching categories or clearing your search query.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredReleases.map((item) => (
                <article
                  key={item.id}
                  className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                    item.isActiveApk
                      ? "border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 via-[#0e1420] to-[#0b0f18]"
                      : "border-white/10 bg-[#0d121d] hover:border-white/20"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <CategoryBadge category={item.category} />
                        {item.isActiveApk && (
                          <span className="rounded-md bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/40">
                            Active APK
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-300">
                        v{item.version}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-white">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {item.releaseNotes || "Published release artifact."}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/5 bg-black/30 p-2.5 text-[11px]">
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          File
                        </span>
                        <span className="block truncate font-mono text-slate-200">
                          {item.fileName}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Size
                        </span>
                        <span className="font-mono text-slate-200">
                          {formatBytes(item.fileSize)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase text-slate-500">
                          Downloads
                        </span>
                        <span className="font-mono text-emerald-300">
                          {item.downloadCount.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/30 px-3 py-2">
                      <span className="truncate font-mono text-[11px] text-cyan-300">
                        SHA-256: {truncateSha256(item.sha256, 14, 10)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopySha(item.id, item.sha256)}
                        className="shrink-0 text-[11px] font-medium text-slate-400 hover:text-white"
                      >
                        {copiedId === item.id ? (
                          <span className="text-emerald-400">Copied ✓</span>
                        ) : (
                          "Copy"
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-white/5">
                    <a
                      href={`/api/releases/${item.id}/download`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-cyan-500 hover:text-slate-950"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download ({formatBytes(item.fileSize)})
                    </a>

                    {item.mirrorUrl && (
                      <a
                        href={item.mirrorUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Mirror
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
