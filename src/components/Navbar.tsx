"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Download,
  Globe,
  Menu,
  Search,
  Shield,
  Tv,
  X,
} from "lucide-react";
import type { IptvCountry } from "@/lib/iptv";

interface NavbarProps {
  countries?: IptvCountry[];
  selectedCountry?: string;
  onSelectCountry?: (code: string) => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  activeApkVersion?: string | null;
}

export function Navbar({
  countries = [],
  selectedCountry = "ALL",
  onSelectCountry,
  searchQuery = "",
  onSearchChange,
  activeApkVersion,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isHome = pathname === "/";
  const currentSearch = isHome && onSearchChange ? searchQuery : localSearch;

  const handleSearchInput = (val: string) => {
    setLocalSearch(val);
    if (isHome && onSearchChange) {
      onSearchChange(val);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHome) {
      const params = new URLSearchParams();
      if (localSearch.trim()) params.set("q", localSearch.trim());
      if (selectedCountry && selectedCountry !== "ALL") {
        params.set("country", selectedCountry);
      }
      router.push(`/${params.toString() ? `?${params.toString()}` : ""}`);
      setMobileMenuOpen(false);
    }
  };

  const handleCountryChange = (code: string) => {
    if (isHome && onSelectCountry) {
      onSelectCountry(code);
    } else {
      const params = new URLSearchParams();
      if (code && code !== "ALL") params.set("country", code);
      router.push(`/${params.toString() ? `?${params.toString()}` : ""}`);
    }
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#07090f]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand Logo */}
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2.5 focus:outline-none"
        >
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-emerald-400 shadow-[0_0_20px_rgba(6,182,212,0.35)] transition-transform duration-200 group-hover:scale-105">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5 text-slate-950"
              aria-hidden="true"
            >
              <path
                d="M7 5.5v13l11-6.5-11-6.5z"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#07090f] bg-emerald-400" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-white">
              bueno<span className="text-cyan-400">stream</span>
            </span>
            <span className="hidden text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400 sm:block">
              Global Live TV
            </span>
          </div>
        </Link>

        {/* Desktop Search + Country Selector */}
        <div className="hidden flex-1 items-center justify-center gap-2.5 md:flex max-w-2xl">
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={currentSearch}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Search live channels, networks, categories..."
              aria-label="Search live channels"
              className="h-10 w-full rounded-xl border border-white/10 bg-[#0e131f] pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 transition focus:border-cyan-500/60 focus:bg-[#111827] focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            />
          </form>

          {countries.length > 0 && (
            <div className="relative shrink-0">
              <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400" />
              <select
                value={selectedCountry}
                onChange={(e) => handleCountryChange(e.target.value)}
                aria-label="Select country"
                className="h-10 max-w-[195px] appearance-none rounded-xl border border-white/10 bg-[#0e131f] pl-9 pr-8 text-sm font-medium text-slate-200 transition hover:border-white/20 focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
              >
                <option value="ALL">All Countries ({countries.length})</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} ({c.channelCount})
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                ▾
              </span>
            </div>
          )}
        </div>

        {/* Desktop Nav Links & Primary Download CTA */}
        <nav className="hidden items-center gap-1.5 lg:flex">
          <Link
            href="/"
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              pathname === "/"
                ? "bg-white/10 text-white"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Tv className="h-4 w-4" />
            Live TV
          </Link>
          <Link
            href="/download"
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              pathname.startsWith("/download")
                ? "bg-white/10 text-white"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Download className="h-4 w-4" />
            Releases
          </Link>
          <Link
            href="/admin"
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              pathname.startsWith("/admin")
                ? "bg-white/10 text-white"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100"
            }`}
          >
            <Shield className="h-4 w-4" />
            Admin
          </Link>

          <a
            href="/download/latest.apk"
            className="ml-2 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.3)] transition hover:brightness-110 active:scale-[0.98]"
          >
            <Download className="h-4 w-4 stroke-[2.25]" />
            <span>Download APK</span>
            {activeApkVersion && (
              <span className="rounded-md bg-slate-950/20 px-1.5 py-0.5 font-mono text-[11px] font-bold">
                v{activeApkVersion}
              </span>
            )}
          </a>
        </nav>

        {/* Mobile Actions */}
        <div className="flex items-center gap-2 lg:hidden">
          <a
            href="/download/latest.apk"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-3 py-2 text-xs font-bold text-slate-950 shadow-sm"
          >
            <Download className="h-3.5 w-3.5 stroke-[2.4]" />
            <span>APK</span>
          </a>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#0e131f] text-slate-200 hover:bg-white/10"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-white/10 bg-[#0a0e17] px-4 py-4 lg:hidden space-y-3">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={currentSearch}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Search live channels..."
              className="h-10 w-full rounded-xl border border-white/10 bg-[#101624] pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
          </form>

          {countries.length > 0 && (
            <select
              value={selectedCountry}
              onChange={(e) => handleCountryChange(e.target.value)}
              aria-label="Select country"
              className="h-10 w-full rounded-xl border border-white/10 bg-[#101624] px-3 text-sm text-slate-200 focus:border-cyan-500/60 focus:outline-none"
            >
              <option value="ALL">All Countries ({countries.length})</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.channelCount})
                </option>
              ))}
            </select>
          )}

          <div className="grid grid-cols-3 gap-2 pt-1">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                pathname === "/"
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
            >
              <Tv className="h-3.5 w-3.5" />
              Live TV
            </Link>
            <Link
              href="/download"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                pathname.startsWith("/download")
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              Downloads
            </Link>
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                pathname.startsWith("/admin")
                  ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                  : "border-white/10 bg-white/5 text-slate-300"
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              Admin
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
