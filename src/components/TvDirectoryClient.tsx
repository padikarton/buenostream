"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { HlsPlayer } from "@/components/HlsPlayer";
import { Navbar } from "@/components/Navbar";
import { formatBytes, truncateSha256 } from "@/lib/format";
import type { IptvCategory, IptvChannel, IptvCountry } from "@/lib/iptv";

export interface ActiveApkSummary {
  id: string;
  title: string;
  version: string;
  versionCode: number | null;
  fileName: string;
  fileSize: number;
  sha256: string;
  downloadCount: number;
  mirrorUrl: string | null;
}

interface TvDirectoryClientProps {
  initialChannels: IptvChannel[];
  initialTotal: number;
  initialTotalPages: number;
  initialSource: "iptv-org" | "fallback";
  countries: IptvCountry[];
  categories: IptvCategory[];
  activeApk: ActiveApkSummary | null;
  backupApkUrl: string;
  initialQuery?: string;
  initialCountry?: string;
}

function ChannelLogo({ name, logo }: { name: string; logo: string | null }) {
  const [failed, setFailed] = useState(false);

  if (!logo || failed) {
    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-slate-800 to-slate-900 text-xs font-bold tracking-wider text-cyan-300">
        {initials || "TV"}
      </div>
    );
  }

  return (
    <img
      src={logo}
      alt={name}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-12 w-12 shrink-0 rounded-xl border border-white/10 bg-slate-950/90 object-contain p-1.5"
    />
  );
}

const FEATURED_COUNTRY_CODES = [
  "US",
  "GB",
  "ES",
  "MX",
  "AR",
  "CO",
  "FR",
  "DE",
  "BR",
  "JP",
  "CA",
  "KR",
];

export function TvDirectoryClient({
  initialChannels,
  initialTotal,
  initialTotalPages,
  initialSource,
  countries,
  categories,
  activeApk,
  backupApkUrl,
  initialQuery = "",
  initialCountry = "ALL",
}: TvDirectoryClientProps) {
  const [channels, setChannels] = useState<IptvChannel[]>(initialChannels);
  const [total, setTotal] = useState(initialTotal);
  const [totalPages, setTotalPages] = useState(initialTotalPages);
  const [source, setSource] = useState(initialSource);

  const [selectedCountry, setSelectedCountry] = useState(initialCountry);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [httpsOnly, setHttpsOnly] = useState(true);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeChannel, setActiveChannel] = useState<IptvChannel | null>(
    initialChannels[0] ?? null
  );
  const [copiedSha, setCopiedSha] = useState(false);

  const playerSectionRef = useRef<HTMLDivElement | null>(null);
  const isFirstRender = useRef(true);

  const quickCountries = useMemo(() => {
    const byCode = new Map(countries.map((c) => [c.code, c]));
    const picked: IptvCountry[] = [];
    for (const code of FEATURED_COUNTRY_CODES) {
      const c = byCode.get(code);
      if (c) picked.push(c);
    }
    if (picked.length < 10) {
      for (const c of countries) {
        if (!picked.some((p) => p.code === c.code)) {
          picked.push(c);
        }
        if (picked.length >= 12) break;
      }
    }
    return picked;
  }, [countries]);

  const topCategories = useMemo(() => categories.slice(0, 12), [categories]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const params = new URLSearchParams({
          country: selectedCountry,
          category: selectedCategory,
          q: searchQuery,
          httpsOnly: String(httpsOnly),
          page: String(page),
          limit: "24",
        });
        const res = await fetch(`/api/channels?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setChannels(data.channels ?? []);
        setTotal(data.total ?? 0);
        setTotalPages(data.totalPages ?? 1);
        if (data.source) setSource(data.source);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setFetchError("Could not refresh channels. Please try again.");
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedCountry, selectedCategory, searchQuery, httpsOnly, page]);

  const handleSelectCountry = (code: string) => {
    setSelectedCountry(code);
    setPage(1);
  };

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    setPage(1);
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    setPage(1);
  };

  const handleResetFilters = () => {
    setSelectedCountry("ALL");
    setSelectedCategory("all");
    setSearchQuery("");
    setHttpsOnly(true);
    setPage(1);
  };

  const handlePlayChannel = (ch: IptvChannel) => {
    setActiveChannel(ch);
    playerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleCopySha = async () => {
    if (!activeApk?.sha256) return;
    try {
      await navigator.clipboard.writeText(activeApk.sha256);
      setCopiedSha(true);
      setTimeout(() => setCopiedSha(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090f]">
      <Navbar
        countries={countries}
        selectedCountry={selectedCountry}
        onSelectCountry={handleSelectCountry}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        activeApkVersion={activeApk?.version ?? null}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-6 sm:px-6">
        {/* Hero Player + Companion APK Rail */}
        <section
          ref={playerSectionRef}
          className="grid grid-cols-1 gap-6 xl:grid-cols-12"
        >
          {/* Cinema HLS Player */}
          <div className="xl:col-span-8">
            <HlsPlayer key={activeChannel?.id ?? "empty"} channel={activeChannel} />
          </div>

          {/* Companion Android APK & Quick Info Card */}
          <aside className="xl:col-span-4 flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-gradient-to-b from-[#111726] to-[#0b0f18] p-5 shadow-xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  <Smartphone className="h-3.5 w-3.5" />
                  Android Companion
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  No Login Required
                </span>
              </div>

              <div>
                <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                  Watch Live TV Everywhere
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                  Stream free public channels right in your browser, or install the signed{" "}
                  <span className="font-semibold text-slate-200">buenostream</span> Android APK
                  for Android TV, Firestick, and mobile with automatic mirror failover.
                </p>
              </div>

              {/* Active APK Metadata Box */}
              {activeApk ? (
                <div className="rounded-xl border border-white/10 bg-[#080b12]/90 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">
                      Latest Signed Build
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                      v{activeApk.version}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                        File Size
                      </span>
                      <span className="font-mono font-semibold text-slate-200">
                        {formatBytes(activeApk.fileSize)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                        Downloads
                      </span>
                      <span className="font-mono font-semibold text-slate-200">
                        {activeApk.downloadCount.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-1.5">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                        SHA-256 Checksum
                      </span>
                      <span className="block truncate font-mono text-[11px] text-cyan-300">
                        {truncateSha256(activeApk.sha256, 12, 10)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySha}
                      aria-label="Copy SHA-256 checksum"
                      className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                    >
                      {copiedSha ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <Check className="h-3 w-3" /> Copied
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <Copy className="h-3 w-3" /> Copy
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#080b12]/90 p-3.5 text-xs text-slate-400">
                  No active APK published yet. Check the releases page for updates.
                </div>
              )}
            </div>

            {/* Primary & Backup Download Buttons */}
            <div className="space-y-2.5 pt-2">
              <a
                href="/download/latest.apk"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-[0_0_28px_rgba(6,182,212,0.3)] transition hover:brightness-110 active:scale-[0.99]"
              >
                <Download className="h-4 w-4 stroke-[2.5]" />
                <span>Download APK</span>
                {activeApk && (
                  <span className="font-mono text-xs opacity-80">
                    ({formatBytes(activeApk.fileSize)})
                  </span>
                )}
              </a>

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={backupApkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/20 hover:bg-white/10"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Mirror / Backup APK</span>
                </a>
                <Link
                  href="/download"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/20 hover:bg-white/10"
                >
                  <span>All Releases</span>
                  <ArrowRight className="h-3.5 w-3.5 text-emerald-400" />
                </Link>
              </div>
            </div>
          </aside>
        </section>

        {/* Directory Filter Bar */}
        <section className="mt-8 space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">
                  Country Live TV Directory
                </h2>
                <p className="text-xs text-slate-400">
                  {total.toLocaleString()} public channels • Source:{" "}
                  <span className="font-mono text-cyan-300">{source}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#0d121d] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-white/20">
                <input
                  type="checkbox"
                  checked={httpsOnly}
                  onChange={(e) => {
                    setHttpsOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="h-3.5 w-3.5 rounded border-white/20 bg-slate-900 accent-cyan-400"
                />
                <span>HTTPS Browser-Ready Only</span>
              </label>

              {(selectedCountry !== "ALL" ||
                selectedCategory !== "all" ||
                searchQuery.trim() !== "") && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Country Quick Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => handleSelectCountry("ALL")}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                selectedCountry === "ALL"
                  ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-[0_0_16px_rgba(6,182,212,0.18)]"
                  : "border-white/10 bg-[#0d121d] text-slate-400 hover:border-white/20 hover:text-slate-200"
              }`}
            >
              🌐 All Countries
            </button>
            {quickCountries.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => handleSelectCountry(c.code)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  selectedCountry === c.code
                    ? "border-cyan-400/50 bg-cyan-400/15 text-cyan-200 shadow-[0_0_16px_rgba(6,182,212,0.18)]"
                    : "border-white/10 bg-[#0d121d] text-slate-400 hover:border-white/20 hover:text-slate-200"
                }`}
              >
                {c.flag} {c.name}{" "}
                <span className="ml-1 font-mono text-[10px] opacity-70">
                  {c.channelCount}
                </span>
              </button>
            ))}
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="mr-1 inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-500">
              <Filter className="h-3.5 w-3.5" />
              Category:
            </span>
            <button
              type="button"
              onClick={() => handleSelectCategory("all")}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                selectedCategory === "all"
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                  : "bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-slate-200"
              }`}
            >
              All
            </button>
            {topCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                  selectedCategory === cat.id
                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                    : "bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-slate-200"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </section>

        {/* Error Banner */}
        {fetchError && (
          <div className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {fetchError}
          </div>
        )}

        {/* Channel Grid */}
        <section className="mt-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-2xl border border-white/5 bg-[#0d121d] p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-white/5" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-3/4 rounded bg-white/5" />
                      <div className="h-3 w-1/2 rounded bg-white/5" />
                    </div>
                  </div>
                  <div className="mt-6 flex gap-2">
                    <div className="h-5 w-16 rounded-md bg-white/5" />
                    <div className="h-5 w-14 rounded-md bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : channels.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0c1019] px-6 py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-400">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-white">
                No matching channels found
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Try clearing your search query, switching countries, or unchecking HTTPS-only to reveal additional HTTP feeds for the Android app.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/30 hover:bg-cyan-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {channels.map((ch) => {
                const isSelected = activeChannel?.id === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handlePlayChannel(ch)}
                    className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 ${
                      isSelected
                        ? "border-cyan-400/70 bg-gradient-to-br from-cyan-500/15 via-[#101827] to-[#0d121d] shadow-[0_0_28px_rgba(6,182,212,0.18)]"
                        : "border-white/10 bg-[#0d121d] hover:-translate-y-0.5 hover:border-white/25 hover:bg-[#121826]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ChannelLogo name={ch.name} logo={ch.logo} />
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-white group-hover:text-cyan-300">
                            {ch.name}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {ch.countryFlag} {ch.countryName}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                          isSelected
                            ? "bg-cyan-400 text-slate-950"
                            : "border border-white/10 bg-white/5 text-slate-300 group-hover:border-cyan-400/40 group-hover:bg-cyan-400/20 group-hover:text-cyan-300"
                        }`}
                      >
                        {isSelected ? (
                          <Radio className="h-4 w-4 animate-pulse" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ch.categories.slice(0, 2).map((cat) => (
                          <span
                            key={cat}
                            className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium capitalize text-slate-300"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {ch.quality && (
                          <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                            {ch.quality}
                          </span>
                        )}
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            ch.isHttps
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {ch.isHttps ? "HTTPS" : "HTTP"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-between border-t border-white/10 pt-5">
              <p className="text-xs text-slate-400">
                Page <span className="font-semibold text-white">{page}</span> of{" "}
                <span className="font-semibold text-white">{totalPages}</span>
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0d121d] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#0d121d] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
