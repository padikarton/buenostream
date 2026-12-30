"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { IptvChannel } from "@/lib/iptv";

interface HlsPlayerProps {
  channel: IptvChannel | null;
}

type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "error";

export function HlsPlayer({ channel }: HlsPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [status, setStatus] = useState<PlayerStatus>("idle");
  const [errorReason, setErrorReason] = useState<string | null>(null);
  const [streamIndex, setStreamIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [retryToken, setRetryToken] = useState(0);

  const streamCandidates = useMemo(() => {
    if (!channel) return [];
    return [channel.streamUrl, ...channel.backupStreams].filter(Boolean);
  }, [channel]);

  const activeStreamUrl = streamCandidates[streamIndex] ?? channel?.streamUrl ?? "";

  const handleFailoverOrError = useCallback(
    (reason: string) => {
      if (streamIndex + 1 < streamCandidates.length) {
        setStreamIndex((prev) => prev + 1);
        setStatus("loading");
        return;
      }
      setStatus("error");
      setErrorReason(reason);
    },
    [streamIndex, streamCandidates.length]
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel || !activeStreamUrl) {
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    // Check mixed content in HTTPS browser asynchronously to satisfy React effect rules
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      activeStreamUrl.startsWith("http://")
    ) {
      const t = setTimeout(() => {
        handleFailoverOrError(
          "This broadcaster serves an unencrypted HTTP stream which browsers block on HTTPS pages. Try opening the stream externally or watching via the Android Companion APK."
        );
      }, 0);
      return () => clearTimeout(t);
    }

    const loadingTimer = setTimeout(() => {
      setStatus("loading");
      setErrorReason(null);
    }, 0);

    const isLikelyHls =
      activeStreamUrl.toLowerCase().includes(".m3u8") ||
      !activeStreamUrl.toLowerCase().match(/\.(mp4|webm|ogg)(\?|$)/);

    if (isLikelyHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        manifestLoadingTimeOut: 10000,
        levelLoadingTimeOut: 10000,
      });
      hlsRef.current = hls;

      hls.loadSource(activeStreamUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.volume = volume;
        video.muted = isMuted;
        video
          .play()
          .then(() => setStatus("playing"))
          .catch(() => {
            // Autoplay blocked with sound — retry muted so stream starts smoothly
            video.muted = true;
            setIsMuted(true);
            video
              .play()
              .then(() => setStatus("playing"))
              .catch(() => setStatus("paused"));
          });
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          handleFailoverOrError(
            "Stream is currently offline, geo-restricted, or blocked by broadcaster CORS policy."
          );
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          handleFailoverOrError(
            "Unable to decode this live stream in the web browser. Use the Android Companion APK or VLC for native playback."
          );
        }
      });

      return () => {
        clearTimeout(loadingTimer);
        hls.destroy();
        hlsRef.current = null;
      };
    }

    // Native HLS (Safari) or direct media file
    video.src = activeStreamUrl;
    video.volume = volume;
    video.muted = isMuted;

    const onCanPlay = () => {
      video
        .play()
        .then(() => setStatus("playing"))
        .catch(() => setStatus("paused"));
    };
    const onError = () => {
      handleFailoverOrError(
        "Stream could not be loaded (offline, geo-blocked, or unsupported codec)."
      );
    };

    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("error", onError);

    return () => {
      clearTimeout(loadingTimer);
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("error", onError);
      video.removeAttribute("src");
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id, activeStreamUrl, retryToken]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video
        .play()
        .then(() => setStatus("playing"))
        .catch(() => {});
    } else {
      video.pause();
      setStatus("paused");
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    const video = videoRef.current;
    if (video) {
      video.volume = nextVol;
      if (nextVol > 0 && isMuted) {
        video.muted = false;
        setIsMuted(false);
      }
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  const handleCopyUrl = async () => {
    if (!activeStreamUrl) return;
    try {
      await navigator.clipboard.writeText(activeStreamUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  if (!channel) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#0e131f] to-[#080b12] p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
          <Tv className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-white">Select a Live Channel</h2>
        <p className="mt-1.5 max-w-md text-sm text-slate-400">
          Pick any public channel from the country directory below to start instant HLS playback.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0b0f18] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
      {/* Cinema Stage */}
      <div
        ref={containerRef}
        className="group relative aspect-video w-full bg-black overflow-hidden"
      >
        <video
          ref={videoRef}
          playsInline
          className="h-full w-full object-contain bg-black"
          onPlay={() => setStatus("playing")}
          onPause={() => {
            if (status !== "error" && status !== "loading") setStatus("paused");
          }}
        />

        {/* Top Live Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent p-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              Live
            </span>
            {channel.quality && (
              <span className="rounded-md border border-white/15 bg-black/50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200 backdrop-blur">
                {channel.quality}
              </span>
            )}
            <span className="rounded-md border border-white/15 bg-black/50 px-2 py-0.5 text-[11px] font-medium text-slate-300 backdrop-blur">
              {channel.countryFlag} {channel.countryName}
            </span>
          </div>

          {streamCandidates.length > 1 && (
            <span className="rounded-md border border-white/15 bg-black/60 px-2 py-0.5 font-mono text-[11px] text-slate-300">
              Feed {streamIndex + 1}/{streamCandidates.length}
            </span>
          )}
        </div>

        {/* Loading Spinner */}
        {status === "loading" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 backdrop-blur-[2px]">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-400/20 border-t-cyan-400" />
            <p className="mt-3 text-xs font-medium tracking-wide text-slate-300">
              Connecting to {channel.name}...
            </p>
          </div>
        )}

        {/* Graceful Error / Offline / Geo-Blocked Fallback */}
        {status === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#090d16]/95 p-6 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-white">
              Stream Unavailable in Browser
            </h3>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-400">
              {errorReason ||
                "This live stream is temporarily offline, geo-blocked, or restricted by CORS."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setStreamIndex(0);
                  setRetryToken((n) => n + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/15"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Stream
              </button>
              <a
                href={activeStreamUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Raw Stream
              </a>
              <a
                href="/download/latest.apk"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110"
              >
                <Download className="h-3.5 w-3.5" />
                Watch in Android APK
              </a>
            </div>
          </div>
        )}

        {/* Bottom Player Controls */}
        {status !== "error" && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/90 via-black/50 to-transparent px-4 py-3 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={status === "playing" ? "Pause stream" : "Play stream"}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white transition hover:bg-cyan-500 hover:text-slate-950"
              >
                {status === "playing" ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? "Unmute" : "Mute"}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="hidden h-1 w-20 cursor-pointer accent-cyan-400 sm:block"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRetryToken((n) => n + 1)}
                title="Reload stream"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="Toggle fullscreen"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Channel Telemetry Bar */}
      <div className="flex flex-col justify-between gap-3 border-t border-white/10 bg-[#0d121d] px-4 py-3.5 sm:flex-row sm:items-center sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          {channel.logo ? (
            <img
              src={channel.logo}
              alt={channel.name}
              className="h-10 w-10 shrink-0 rounded-xl border border-white/10 bg-slate-900 object-contain p-1"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-800 text-xs font-bold text-cyan-300">
              {channel.name.slice(0, 2).toUpperCase()}
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-bold text-white">
                {channel.name}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                <Radio className="h-2.5 w-2.5" />
                HLS
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>
                {channel.countryFlag} {channel.countryName}
              </span>
              {channel.network && (
                <>
                  <span className="text-slate-600">•</span>
                  <span className="truncate">{channel.network}</span>
                </>
              )}
              <span className="text-slate-600">•</span>
              <span className="capitalize">{channel.categories.join(", ")}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
          >
            {copiedUrl ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied M3U8</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy Stream URL</span>
              </>
            )}
          </button>

          {channel.website && (
            <a
              href={channel.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Broadcaster</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
