"use client";

import { useEffect, useRef, useState } from "react";
import { cleanTitle } from "@/components/LibraryBrowser";
import { PLAYER_CSS } from "@/components/playerCss";
import { VideoSessionEnded } from "@/lib/appVideoSource";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const PLAYBACK_RATES = [1, 1.5, 2, 0.5];

function IconPlay({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}
function IconPause() {
  return (
    <span style={{ display: "flex", gap: 3 }}>
      <span style={{ width: 4, height: 14, borderRadius: 1, background: "#fff" }} />
      <span style={{ width: 4, height: 14, borderRadius: 1, background: "#fff" }} />
    </span>
  );
}
function IconVolume({ muted, size = 18 }: { muted: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {!muted && <path d="M15.5 8.5a5 5 0 0 1 0 7" />}
      {muted && <path d="M17 9l4 6M21 9l-4 6" />}
    </svg>
  );
}
function IconMaximize({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}
function IconClose({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

// Independent copy of the website's /watch player, adapted for
// subscription-token streaming instead of a one-off grant token - kept as
// its own file rather than editing the original so the existing event-link
// flow is never touched by anything this app needs.
// Diagnostics for the admin page (desktop app only; no-op in a browser).
// Only the server's host name is reported, never the address itself (it has a ticket in it).
function viaOf(url: string | null): string {
  if (!url) return "none";
  try {
    const u = new URL(url, "http://x");
    return u.hostname.endsWith(".workers.dev") ? u.hostname.replace(".workers.dev", "") : "site";
  } catch {
    return "unknown";
  }
}
function report(kind: string, ok: boolean, detail: Record<string, unknown>) {
  try {
    window.spkApp?.logIssue?.(kind, ok, detail);
  } catch {}
}

export default function AppVideoPlayer({
  getStreamUrl,
  fallbackUrl,
  infoUrl,
  title,
  subscriberLabel,
  expiresAt,
  onClose,
  onSessionInvalid,
}: {
  // Resolves the address to play from (a fresh short-lived one each call).
  getStreamUrl: (alt?: boolean) => Promise<string>;
  // This site's own route, used if the primary source keeps failing.
  fallbackUrl: string;
  infoUrl: string;
  title: string;
  subscriberLabel: string;
  expiresAt: number;
  onClose: () => void;
  onSessionInvalid: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  // The player always fills the screen (no card step).
  const [isFullscreen] = useState(true);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [watermarkInset, setWatermarkInset] = useState({ top: 0, left: 0 });
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [ready, setReady] = useState(false);
  const loadStart = useRef(0);
  const startReported = useRef(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const renewals = useRef(0);
  const resumeAt = useRef<{ time: number; play: boolean } | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasAutoFullscreened = useRef(false);

  function showControls() {
    setControlsVisible(true);
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    if (videoRef.current && !videoRef.current.paused) {
      hideTimeoutRef.current = setTimeout(() => setControlsVisible(false), 4000);
    }
  }

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  useEffect(() => {
    // Best effort: go to real fullscreen straight away (opened by a click).
    containerRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isFullscreen) {
      setWatermarkInset({ top: 0, left: 0 });
      return;
    }
    const container = containerRef.current;
    const video = videoRef.current;
    if (!container || !video) return;

    function update() {
      if (!container || !video) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) {
        setWatermarkInset({ top: 0, left: 0 });
        return;
      }
      const containerRatio = container.clientWidth / container.clientHeight;
      const videoRatio = vw / vh;
      let top = 0;
      let left = 0;
      if (videoRatio > containerRatio) {
        const renderedHeight = container.clientWidth / videoRatio;
        top = (container.clientHeight - renderedHeight) / 2;
      } else {
        const renderedWidth = container.clientHeight * videoRatio;
        left = (container.clientWidth - renderedWidth) / 2;
      }
      setWatermarkInset({ top, left });
    }

    update();
    window.addEventListener("resize", update);
    video.addEventListener("loadedmetadata", update);
    return () => {
      window.removeEventListener("resize", update);
      video.removeEventListener("loadedmetadata", update);
    };
  }, [isFullscreen, duration]);

  // Each (re)load asks for a fresh address. A ticket-based address expires,
  // so an error mid-song first tries a new one and picks up where it left
  // off; if that doesn't help it switches to this site's own route.
  useEffect(() => {
    let cancelled = false;
    setLoadError(false);
    setReady(false);
    setSrc(null);
    renewals.current = 0;
    resumeAt.current = null;
    loadStart.current = Date.now();
    startReported.current = false;
    getStreamUrl()
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof VideoSessionEnded) onSessionInvalid();
        else {
          report("play_error", false, { stage: "get_link", msg: e instanceof Error ? e.message.slice(0, 120) : "unknown" });
          setLoadError(true);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  function switchSource(next: string) {
    const video = videoRef.current;
    resumeAt.current = { time: video?.currentTime ?? 0, play: !!video && !video.paused };
    setReady(false);
    setSrc(next);
  }

  // The video streams straight from the server in ranges (no whole-file
  // download into a blob), so nothing but the player's in-memory buffer
  // holds the picture - no plain copy is left in the app's data folder.
  // <video> can't tell us *why* a request failed, so we work it out.
  async function handleVideoError() {
    if (!src) return;
    report("play_error", false, { stage: src === fallbackUrl ? "site_route" : "primary", via: viaOf(src), renewals: renewals.current, at: Math.round(videoRef.current?.currentTime ?? 0) });
    if (src !== fallbackUrl && renewals.current < 1) {
      renewals.current++;
      try {
        const next = await getStreamUrl(true); // asks the second video server first, if there is one
        if (next !== src) return switchSource(next); // e.g. the ticket had expired
      } catch (e) {
        if (e instanceof VideoSessionEnded) return onSessionInvalid();
      }
    }
    if (src !== fallbackUrl) return switchSource(fallbackUrl); // primary source keeps failing
    // On this site's own route: ask it for one byte - a 401 means the subscription ended.
    try {
      const res = await fetch(src, { headers: { Range: "bytes=0-0" }, cache: "no-store" });
      if (res.status === 401) return onSessionInvalid();
    } catch {
      // offline or server unreachable - fall through to the retry screen
    }
    report("play_error", false, { stage: "gave_up", via: viaOf(src) });
    setLoadError(true);
  }

  // Streamed WebM often reports an unknown (Infinity) length; use Drive's.
  async function handleDuration(video: HTMLVideoElement) {
    const resume = resumeAt.current;
    if (resume) {
      resumeAt.current = null;
      video.currentTime = resume.time;
      if (resume.play) video.play().catch(() => {});
    }
    if (Number.isFinite(video.duration)) return setDuration(video.duration);
    try {
      const res = await fetch(infoUrl, { cache: "no-store" });
      const { durationMs } = (await res.json()) as { durationMs?: number | null };
      if (durationMs) setDuration(durationMs / 1000);
    } catch {
      // no length available: the time display just stays at 00:00
    }
  }

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || !ready) return;
    if (video.paused) {
      video.play();
      showControls();
      const isPhoneSized = Math.min(window.innerWidth, window.innerHeight) <= 500;
      if (isPhoneSized && !hasAutoFullscreened.current && containerRef.current) {
        hasAutoFullscreened.current = true;
        containerRef.current.requestFullscreen().catch(() => {});
      }
    } else {
      video.pause();
    }
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }

  function handleVolumeChange(e: React.ChangeEvent<HTMLInputElement>) {
    const video = videoRef.current;
    if (!video) return;
    const next = Number(e.target.value);
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setMuted(video.muted);
  }

  function cyclePlaybackRate() {
    const video = videoRef.current;
    if (!video) return;
    const next = PLAYBACK_RATES[(PLAYBACK_RATES.indexOf(playbackRate) + 1) % PLAYBACK_RATES.length];
    video.playbackRate = next;
    setPlaybackRate(next);
  }

  function toggleFullscreen() {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else container.requestFullscreen();
  }

  function ratioFromPointer(e: { clientX: number }, rect: DOMRect) {
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const video = videoRef.current;
    if (!video || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    video.currentTime = ratioFromPointer(e, rect) * duration;
  }

  function handleSeekHover(e: React.MouseEvent<HTMLDivElement>) {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoverRatio(ratioFromPointer(e, rect));
  }

  const progressPct = duration ? (currentTime / duration) * 100 : 0;

  return (
    <div className="pl-backdrop" onClick={onClose}>
      <style>{PLAYER_CSS}</style>
      <div
        ref={containerRef}
        className={`pl-frame${isFullscreen ? " pl-full" : ""}${controlsVisible ? "" : " pl-idle"}`}
        onClick={(e) => e.stopPropagation()}
        onMouseMove={showControls}
        onMouseLeave={() => {
          if (videoRef.current && !videoRef.current.paused) setControlsVisible(false);
        }}
      >
        <video
          key={reloadKey}
          ref={videoRef}
          src={src ?? undefined}
          preload="auto"
          onCanPlay={() => {
            setReady(true);
            if (!startReported.current) {
              startReported.current = true;
              report("stream_start", true, { ms: Date.now() - loadStart.current, via: viaOf(src) });
            }
          }}
          onError={handleVideoError}
          playsInline
          className="pl-video"
          style={{ objectFit: isFullscreen ? "contain" : "cover" }}
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => handleDuration(e.currentTarget)}
          onDurationChange={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
        />

        <div className="pl-wm" style={{ top: watermarkInset.top + 10, left: watermarkInset.left + 10 }}>
          <div className="l1">Subscriber access for {subscriberLabel}</div>
          <div className="l1">renews/expires {new Date(expiresAt).toLocaleString()}</div>
          <div className="l3">&copy; {now.getFullYear()} Satya Pyla Karaoke</div>
          <div className="l4">{now.toLocaleString()}</div>
        </div>

        <button className="pl-close" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>

        {loadError && (
          <div className="pl-center pl-card">
            <p>Couldn&apos;t load this video.</p>
            <button className="pl-retry" onClick={() => setReloadKey((k) => k + 1)}>
              Try again
            </button>
          </div>
        )}

        {!loadError && !ready && (
          <div className="pl-center">
            <div className="pl-spinner" />
            <p>Loading…</p>
          </div>
        )}

        {!loadError && ready && !playing && (
          <button className="pl-bigplay" onClick={togglePlay} aria-label="Play">
            <IconPlay size={34} />
          </button>
        )}

        <div className="pl-bar">
          <div className="pl-title" title={title}>
            {cleanTitle(title)}
          </div>
          <div
            className="pl-seek"
            onClick={seek}
            onMouseMove={handleSeekHover}
            onMouseLeave={() => setHoverRatio(null)}
            onTouchMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setHoverRatio(ratioFromPointer(e.touches[0], rect));
            }}
            onTouchEnd={(e) => {
              const video = videoRef.current;
              const rect = e.currentTarget.getBoundingClientRect();
              if (video && duration && e.changedTouches[0]) {
                video.currentTime = ratioFromPointer(e.changedTouches[0], rect) * duration;
              }
              setHoverRatio(null);
            }}
          >
            <div className="pl-track">
              <div className="pl-fill" style={{ width: `${progressPct}%` }} />
              <div className="pl-thumb" style={{ left: `${progressPct}%` }} />
              {hoverRatio !== null && (
                <div className="pl-hover" style={{ left: `${hoverRatio * 100}%` }}>
                  {formatTime(hoverRatio * duration)}
                </div>
              )}
            </div>
          </div>
          <div className="pl-row">
            <button className="pl-btn" onClick={togglePlay} disabled={!ready} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <IconPause /> : <IconPlay size={20} />}
            </button>
            <button className="pl-btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
              <IconVolume muted={muted} />
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={handleVolumeChange}
              aria-label="Volume"
              className="pl-vol player-volume"
            />
            <span className="pl-time">
              {formatTime(currentTime)}
              <i>/</i>
              {formatTime(duration)}
            </span>
            <span className="pl-spacer" />
            <button className="pl-speed" onClick={cyclePlaybackRate} aria-label="Playback speed">
              {playbackRate}x
            </button>
            <button className="pl-btn" onClick={toggleFullscreen} aria-label="Fullscreen">
              <IconMaximize />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
