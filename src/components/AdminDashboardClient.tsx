"use client";

import { useState } from "react";
import {
  Archive,
  Check,
  CloudUpload,
  Copy,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { formatBytes, formatDateShort, truncateSha256 } from "@/lib/format";

export interface AdminUserSummary {
  id: string;
  email: string;
  name: string;
}

export interface AdminReleaseItem {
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
  storageProvider: string;
  storageUrl: string | null;
  mirrorUrl: string | null;
  releaseNotes: string;
  isActiveApk: boolean;
  isVisible: boolean;
  isArchived: boolean;
  downloadCount: number;
  publishedAt: string;
}

export interface AdminMirrorItem {
  id: string;
  label: string;
  baseUrl: string;
  apkUrl: string | null;
  region: string;
  priority: number;
  isActive: boolean;
  isPrimary: boolean;
  notes: string;
}

interface AdminDashboardClientProps {
  initialAdmin: AdminUserSummary | null;
  initialReleases: AdminReleaseItem[];
  initialMirrors: AdminMirrorItem[];
  storageMode: "s3" | "db";
  allowLegacyDbUploads: boolean;
  maxUploadSizeMb: number;
}

export function AdminDashboardClient({
  initialAdmin,
  initialReleases,
  initialMirrors,
  storageMode,
  allowLegacyDbUploads,
  maxUploadSizeMb,
}: AdminDashboardClientProps) {
  const [admin, setAdmin] = useState<AdminUserSummary | null>(initialAdmin);
  const [releases, setReleases] = useState<AdminReleaseItem[]>(initialReleases);
  const [mirrors, setMirrors] = useState<AdminMirrorItem[]>(initialMirrors);

  // Login form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Tabs
  const [activeTab, setActiveTab] = useState<"releases" | "mirrors">("releases");

  // Upload form state
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<"apk" | "patch" | "media" | "other">("apk");
  const [version, setVersion] = useState("");
  const [versionCode, setVersionCode] = useState("");
  const [mirrorUrl, setMirrorUrl] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [setAsActiveApk, setSetAsActiveApk] = useState(true);
  const [isVisible, setIsVisible] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Action feedback
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Mirror form state
  const [mLabel, setMLabel] = useState("");
  const [mBaseUrl, setMBaseUrl] = useState("");
  const [mApkUrl, setMApkUrl] = useState("");
  const [mRegion, setMRegion] = useState("Global");
  const [mPriority, setMPriority] = useState("10");
  const [mIsPrimary, setMIsPrimary] = useState(false);
  const [mNotes, setMNotes] = useState("");
  const [mirrorSaving, setMirrorSaving] = useState(false);
  const [mirrorError, setMirrorError] = useState<string | null>(null);

  const refreshAdminData = async () => {
    const [relRes, mirRes] = await Promise.all([
      fetch("/api/admin/releases"),
      fetch("/api/admin/mirrors"),
    ]);
    if (relRes.ok) {
      const relJson = await relRes.json();
      setReleases(relJson.releases ?? []);
    }
    if (mirRes.ok) {
      const mirJson = await mirRes.json();
      setMirrors(mirJson.mirrors ?? []);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Sign-in failed.");
        return;
      }
      setAdmin(data.admin);
      await refreshAdminData();
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAdmin(null);
    setReleases([]);
    setMirrors([]);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setUploadFeedback({ type: "error", message: "Please select a file to upload." });
      return;
    }

    setUploading(true);
    setUploadFeedback(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title);
      fd.append("category", category);
      fd.append("version", version);
      if (versionCode.trim()) fd.append("versionCode", versionCode.trim());
      if (mirrorUrl.trim()) fd.append("mirrorUrl", mirrorUrl.trim());
      fd.append("releaseNotes", releaseNotes);
      fd.append("setAsActiveApk", String(setAsActiveApk && category === "apk"));
      fd.append("isVisible", String(isVisible));

      const res = await fetch("/api/admin/releases/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadFeedback({
          type: "error",
          message: data.error || "Upload failed.",
        });
        return;
      }

      setUploadFeedback({
        type: "success",
        message: `Published "${data.release.fileName}" (SHA-256: ${truncateSha256(
          data.release.sha256,
          10,
          8
        )})`,
      });
      setFile(null);
      setTitle("");
      setVersion("");
      setVersionCode("");
      setMirrorUrl("");
      setReleaseNotes("");
      await refreshAdminData();
    } catch {
      setUploadFeedback({
        type: "error",
        message: "Network error during multipart upload.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handlePatchRelease = async (
    id: string,
    payload: Record<string, unknown>
  ) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/releases/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await refreshAdminData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRelease = async (id: string, fileName: string) => {
    if (!window.confirm(`Delete "${fileName}" permanently?`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/releases/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshAdminData();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateMirror = async (e: React.FormEvent) => {
    e.preventDefault();
    setMirrorSaving(true);
    setMirrorError(null);
    try {
      const res = await fetch("/api/admin/mirrors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: mLabel,
          baseUrl: mBaseUrl,
          apkUrl: mApkUrl || null,
          region: mRegion,
          priority: Number(mPriority) || 10,
          isActive: true,
          isPrimary: mIsPrimary,
          notes: mNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMirrorError(data.error || "Failed to add mirror.");
        return;
      }
      setMLabel("");
      setMBaseUrl("");
      setMApkUrl("");
      setMNotes("");
      setMIsPrimary(false);
      await refreshAdminData();
    } catch {
      setMirrorError("Network error adding mirror.");
    } finally {
      setMirrorSaving(false);
    }
  };

  const handlePatchMirror = async (
    id: string,
    payload: Record<string, unknown>
  ) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/mirrors/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) await refreshAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMirror = async (id: string, label: string) => {
    if (!window.confirm(`Remove mirror "${label}"?`)) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/mirrors/${id}`, {
        method: "DELETE",
      });
      if (res.ok) await refreshAdminData();
    } finally {
      setBusyId(null);
    }
  };

  const handleCopySha = async (id: string, sha256: string) => {
    try {
      await navigator.clipboard.writeText(sha256);
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 2000);
    } catch {
      // ignore
    }
  };

  const activeApk = releases.find((r) => r.isActiveApk);
  const totalDownloads = releases.reduce((sum, r) => sum + r.downloadCount, 0);

  if (!admin) {
    return (
      <div className="min-h-screen flex flex-col bg-[#07090f]">
        <Navbar activeApkVersion={null} />
        <main className="mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4 py-16">
          <div className="w-full rounded-3xl border border-white/10 bg-gradient-to-b from-[#111726] to-[#0a0e17] p-8 shadow-2xl">
            <div className="mb-6 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                <Lock className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-bold text-white">Admin Console</h1>
              <p className="mt-1.5 text-xs text-slate-400">
                Protected release publishing, APK signing metadata & mirror failover management.
              </p>
            </div>

            {loginError && (
              <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Admin Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@buenostream.tv"
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#070a11] px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#070a11] px-3.5 text-sm text-white placeholder:text-slate-600 focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-sm font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
              >
                {loginLoading ? "Signing in..." : "Sign In to Admin"}
              </button>
            </form>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#07090f]">
      <Navbar activeApkVersion={activeApk?.version ?? null} />

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-8 sm:px-6 space-y-8">
        {/* Header Row */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Authenticated Session
              </span>
              <span className="font-mono text-xs text-slate-400">{admin.email}</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              BuenoStream Release & Mirror Console
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={refreshAdminData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Stats Strip */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#0d121d] p-4">
            <span className="text-xs font-medium text-slate-400">Active Fallback APK</span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-emerald-300">
                {activeApk ? `v${activeApk.version}` : "None"}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {activeApk ? formatBytes(activeApk.fileSize) : "—"}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d121d] p-4">
            <span className="text-xs font-medium text-slate-400">Total Releases</span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-white">
                {releases.length}
              </span>
              <span className="text-[11px] text-slate-500">
                {releases.filter((r) => r.isVisible && !r.isArchived).length} public
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d121d] p-4">
            <span className="text-xs font-medium text-slate-400">Total Downloads</span>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="font-mono text-xl font-bold text-cyan-300">
                {totalDownloads.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-500">all artifacts</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d121d] p-4">
            <span className="text-xs font-medium text-slate-400">Object Storage Backend</span>
            <div className="mt-1.5 flex items-center gap-2">
              {storageMode === "s3" ? (
                <>
                  <HardDrive className="h-4 w-4 text-emerald-400" />
                  <span className="text-sm font-bold text-white">S3 / Cloudflare R2</span>
                </>
              ) : (
                <>
                  <Database className="h-4 w-4 text-amber-400" />
                  <span className="text-sm font-bold text-amber-200">
                    {allowLegacyDbUploads
                      ? "PostgreSQL Blob (Dev only)"
                      : "PostgreSQL Blob (Legacy only)"}
                  </span>
                </>
              )}
            </div>
          </div>
        </section>

        {storageMode !== "s3" && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
          >
            {allowLegacyDbUploads
              ? "S3-compatible object storage is not configured. Development uploads use PostgreSQL blobs; configure S3/R2 before deploying because PostgreSQL blobs are not durable artifact storage."
              : "S3-compatible object storage is not configured. PostgreSQL blobs are available only for legacy downloads; publishing uploads is disabled. Configure the complete S3/R2 credentials in the server environment."}
          </div>
        )}

        {/* Tab Switcher */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("releases")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === "releases"
                ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Releases & APK Uploads ({releases.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("mirrors")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === "mirrors"
                ? "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40"
                : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Server className="h-3.5 w-3.5" />
            Companion App Mirrors ({mirrors.length})
          </button>
        </div>

        {activeTab === "releases" ? (
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
            {/* Multipart Upload Form */}
            <section className="xl:col-span-4 rounded-2xl border border-white/10 bg-[#0d121d] p-5 space-y-4 h-fit">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                  <CloudUpload className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Upload New Release</h2>
                  <p className="text-[11px] text-slate-400">
                    Max {maxUploadSizeMb} MB • Auto SHA-256 verification
                  </p>
                </div>
              </div>

              {uploadFeedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    uploadFeedback.type === "success"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  }`}
                >
                  {uploadFeedback.message}
                </div>
              )}

              <form onSubmit={handleUpload} className="space-y-3.5">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#080b12] px-4 py-5 text-center transition hover:border-cyan-400/50">
                  <Upload className="mb-2 h-5 w-5 text-cyan-400" />
                  <span className="text-xs font-semibold text-white">
                    {file ? file.name : "Choose APK, ZIP, M3U8, or Patch File"}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500">
                    {file ? formatBytes(file.size) : "Multipart upload directly to object storage"}
                  </span>
                  <input
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Release Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="BuenoStream Android APK"
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as "apk" | "patch" | "media" | "other")
                      }
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-2.5 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    >
                      <option value="apk">Android APK</option>
                      <option value="patch">Patch / EPG</option>
                      <option value="media">Media / Playlist</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Version *
                    </label>
                    <input
                      type="text"
                      required
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      placeholder="2.4.1"
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 font-mono text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Version Code
                    </label>
                    <input
                      type="number"
                      value={versionCode}
                      onChange={(e) => setVersionCode(e.target.value)}
                      placeholder="241"
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 font-mono text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Backup Mirror URL
                    </label>
                    <input
                      type="url"
                      value={mirrorUrl}
                      onChange={(e) => setMirrorUrl(e.target.value)}
                      placeholder="https://mirror.buenostream.tv/..."
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Release Notes
                  </label>
                  <textarea
                    rows={3}
                    value={releaseNotes}
                    onChange={(e) => setReleaseNotes(e.target.value)}
                    placeholder="Changelog, supported ABIs, bug fixes..."
                    className="w-full rounded-xl border border-white/10 bg-[#080b12] p-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 rounded-xl border border-white/5 bg-[#080b12] p-3 text-xs">
                  {category === "apk" && (
                    <label className="flex cursor-pointer items-center gap-2 text-slate-200">
                      <input
                        type="checkbox"
                        checked={setAsActiveApk}
                        onChange={(e) => setSetAsActiveApk(e.target.checked)}
                        className="h-3.5 w-3.5 accent-emerald-400"
                      />
                      <span>Promote atomically as Active APK (/latest)</span>
                    </label>
                  )}
                  <label className="flex cursor-pointer items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={(e) => setIsVisible(e.target.checked)}
                      className="h-3.5 w-3.5 accent-cyan-400"
                    />
                    <span>Visible in public /download catalog</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={
                    uploading ||
                    (storageMode !== "s3" && !allowLegacyDbUploads)
                  }
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
                >
                  <CloudUpload className="h-4 w-4" />
                  {uploading ? "Uploading & Hashing..." : "Publish Release"}
                </button>
              </form>
            </section>

            {/* Releases Table */}
            <section className="xl:col-span-8 space-y-3">
              {releases.map((r) => (
                <div
                  key={r.id}
                  className={`rounded-2xl border p-4 transition ${
                    r.isActiveApk
                      ? "border-emerald-500/40 bg-emerald-500/[0.06]"
                      : r.isArchived
                      ? "border-white/5 bg-[#090c13] opacity-70"
                      : "border-white/10 bg-[#0d121d]"
                  }`}
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-200">
                          {r.category}
                        </span>
                        <span className="font-mono text-xs font-bold text-cyan-300">
                          v{r.version}
                        </span>
                        {r.isActiveApk && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300 ring-1 ring-emerald-500/40">
                            <Star className="h-3 w-3 fill-current" />
                            Active APK
                          </span>
                        )}
                        {!r.isVisible && (
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            Hidden
                          </span>
                        )}
                        {r.isArchived && (
                          <span className="rounded-md bg-slate-700/60 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                            Archived
                          </span>
                        )}
                      </div>

                      <h3 className="truncate text-sm font-bold text-white">{r.title}</h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                        <span className="font-mono">{r.fileName}</span>
                        <span className="font-mono">{formatBytes(r.fileSize)}</span>
                        <span>{r.downloadCount.toLocaleString()} downloads</span>
                        <span>{formatDateShort(r.publishedAt)}</span>
                        <span className="font-mono uppercase text-slate-500">
                          [{r.storageProvider}]
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="font-mono text-[11px] text-slate-400">
                          SHA-256: {truncateSha256(r.sha256, 12, 10)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopySha(r.id, r.sha256)}
                          className="text-[11px] text-cyan-400 hover:underline"
                        >
                          {copiedId === r.id ? (
                            <span className="inline-flex items-center gap-0.5 text-emerald-400">
                              <Check className="h-3 w-3" /> Copied
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5">
                              <Copy className="h-3 w-3" /> Copy
                            </span>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {r.category === "apk" && !r.isActiveApk && !r.isArchived && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() =>
                            handlePatchRelease(r.id, { setAsActiveApk: true })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          <Star className="h-3.5 w-3.5" />
                          Set Active APK
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          handlePatchRelease(r.id, { isVisible: !r.isVisible })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 disabled:opacity-50"
                      >
                        {r.isVisible ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" /> Hide
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" /> Show
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() =>
                          handlePatchRelease(r.id, { isArchived: !r.isArchived })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 disabled:opacity-50"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        {r.isArchived ? "Unarchive" : "Archive"}
                      </button>

                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleDeleteRelease(r.id, r.fileName)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </section>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
            {/* Add Mirror Form */}
            <section className="xl:col-span-4 rounded-2xl border border-white/10 bg-[#0d121d] p-5 space-y-4 h-fit">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                  <Plus className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">Add Failover Mirror</h2>
                  <p className="text-[11px] text-slate-400">
                    Exposed publicly at /api/mirrors for the Android app
                  </p>
                </div>
              </div>

              {mirrorError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {mirrorError}
                </div>
              )}

              <form onSubmit={handleCreateMirror} className="space-y-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Mirror Label *
                  </label>
                  <input
                    type="text"
                    required
                    value={mLabel}
                    onChange={(e) => setMLabel(e.target.value)}
                    placeholder="LATAM Backup CDN"
                    className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Base Domain URL *
                  </label>
                  <input
                    type="url"
                    required
                    value={mBaseUrl}
                    onChange={(e) => setMBaseUrl(e.target.value)}
                    placeholder="https://latam-mirror.buenostream.tv"
                    className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Direct Backup APK URL
                  </label>
                  <input
                    type="url"
                    value={mApkUrl}
                    onChange={(e) => setMApkUrl(e.target.value)}
                    placeholder="https://latam-mirror.buenostream.tv/latest.apk"
                    className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Region
                    </label>
                    <input
                      type="text"
                      value={mRegion}
                      onChange={(e) => setMRegion(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                      Priority (1=top)
                    </label>
                    <input
                      type="number"
                      value={mPriority}
                      onChange={(e) => setMPriority(e.target.value)}
                      className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 font-mono text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Notes
                  </label>
                  <input
                    type="text"
                    value={mNotes}
                    onChange={(e) => setMNotes(e.target.value)}
                    placeholder="Regional backup endpoint"
                    className="h-9 w-full rounded-xl border border-white/10 bg-[#080b12] px-3 text-xs text-white focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={mIsPrimary}
                    onChange={(e) => setMIsPrimary(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  <span>Mark as Primary Origin</span>
                </label>
                <button
                  type="submit"
                  disabled={mirrorSaving}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
                >
                  {mirrorSaving ? "Saving..." : "Add Mirror Endpoint"}
                </button>
              </form>
            </section>

            {/* Mirrors List */}
            <section className="xl:col-span-8 space-y-3">
              {mirrors.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                    m.isPrimary
                      ? "border-cyan-500/40 bg-cyan-500/[0.06]"
                      : "border-white/10 bg-[#0d121d]"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-white">{m.label}</h3>
                      {m.isPrimary && (
                        <span className="rounded-md bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                          Primary
                        </span>
                      )}
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          m.isActive
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {m.isActive ? "Active" : "Disabled"}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        Priority #{m.priority} • {m.region}
                      </span>
                    </div>
                    <p className="truncate font-mono text-xs text-cyan-300">{m.baseUrl}</p>
                    {m.apkUrl && (
                      <p className="truncate font-mono text-[11px] text-slate-400">
                        APK: {m.apkUrl}
                      </p>
                    )}
                    {m.notes && <p className="text-xs text-slate-500">{m.notes}</p>}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!m.isPrimary && (
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => handlePatchMirror(m.id, { isPrimary: true })}
                        className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                      >
                        Set Primary
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() =>
                        handlePatchMirror(m.id, { isActive: !m.isActive })
                      }
                      className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10"
                    >
                      {m.isActive ? "Disable" : "Enable"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === m.id}
                      onClick={() => handleDeleteMirror(m.id, m.label)}
                      className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
