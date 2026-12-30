import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-[#06080d] py-10 text-sm text-slate-400">
      <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-base font-bold text-white">
            <span>
              bueno<span className="text-cyan-400">stream</span>
            </span>
            <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-300">
              Open Directory
            </span>
          </div>
          <p className="max-w-xl text-xs text-slate-500">
            Free public live TV directory powered by the community{" "}
            <a
              href="https://github.com/iptv-org/iptv"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 underline decoration-slate-600 hover:text-cyan-300"
            >
              iptv-org
            </a>{" "}
            metadata ecosystem. No login or registration required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-400">
          <Link href="/" className="hover:text-white transition">
            Live TV Directory
          </Link>
          <Link href="/download" className="hover:text-white transition">
            Android APK & Releases
          </Link>
          <a href="/api/mirrors" className="hover:text-white transition">
            /api/mirrors
          </a>
          <a href="/api/health" className="hover:text-white transition">
            /api/health
          </a>
          <Link href="/admin" className="hover:text-white transition">
            Admin Console
          </Link>
        </div>
      </div>
    </footer>
  );
}
