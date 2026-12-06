"use client";

import { useEffect, useRef, useState } from "react";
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

function iconButtonStyle(size: number): React.CSSProperties {
  return {
    width: size,
    height: size,
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "none",
    border: "none",
    borderRadius: 6,
    color: "#fff",
    cursor: "pointer",
  };
}

// Independent copy of the website's /watch player, adapted for
// subscription-token streaming instead of a one-off grant token - kept as
// its own file rather than editing the original so the existing event-link
// flow is never touched by anything this app needs.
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
  getStreamUrl: () => Promise<string>;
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [watermarkInset, setWatermarkInset] = useState({ top: 0, left: 0 });
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [ready, setReady] = useState(false);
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
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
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
    getStreamUrl()
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof VideoSessionEnded) onSessionInvalid();
        else setLoadError(true);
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
    if (src !== fallbackUrl && renewals.current < 1) {
      renewals.current++;
      try {
        const next = await getStreamUrl();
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
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10,13,18,.82)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "clamp(8px, 3vw, 24px)",
      }}
    >
      <div
        ref={containerRef}
        onClick={(e) => e.stopPropagation()}
        onMouseMove={showControls}
        onMouseLeave={() => {
          if (videoRef.current && !videoRef.current.paused) setControlsVisible(false);
        }}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 1080,
          aspectRatio: "16/9",
          borderRadius: isFullscreen ? 0 : 14,
          overflow: "hidden",
          background: "#000",
        }}
      >
        <video
          key={reloadKey}
          ref={videoRef}
          src={src ?? undefined}
          preload="auto"
          onCanPlay={() => setReady(true)}
          onError={handleVideoError}
          playsInline
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            objectFit: isFullscreen ? "contain" : "cover",
          }}
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => handleDuration(e.currentTarget)}
          onDurationChange={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
        />

        <div
          style={{
            position: "absolute",
            top: watermarkInset.top + 10,
            left: watermarkInset.left + 10,
            textAlign: "left",
            color: "rgba(255,255,255,.95)",
            background: "rgba(0,0,0,.5)",
            padding: "clamp(13px, 2.2vh, 18px) clamp(18px, 3vw, 24px)",
            borderRadius: 8,
            pointerEvents: "none",
            zIndex: 2,
            lineHeight: 1.5,
            maxWidth: "80%",
          }}
        >
          <div style={{ fontSize: "clamp(1.3rem, 3.4vh, 1.7rem)", fontWeight: 700 }}>
            Subscriber access for {subscriberLabel}
          </div>
          <div style={{ fontSize: "clamp(1.3rem, 3.4vh, 1.7rem)", fontWeight: 700 }}>
            renews/expires {new Date(expiresAt).toLocaleString()}
          </div>
          <div style={{ fontSize: "clamp(1.05rem, 2.5vh, 1.3rem)", color: "rgba(255,255,255,.85)" }}>
            &copy; {now.getFullYear()} Satya Pyla Karaoke
          </div>
          <div style={{ fontSize: "clamp(.95rem, 2.1vh, 1.15rem)", color: "rgba(255,255,255,.65)" }}>
            {now.toLocaleString()}
          </div>
        </div>

        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            zIndex: 3,
            background: "rgba(0,0,0,.4)",
            width: 36,
            height: 36,
            borderRadius: "50%",
            border: "none",
            color: "#fff",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: controlsVisible ? 1 : 0,
            pointerEvents: controlsVisible ? "auto" : "none",
            transition: "opacity .2s ease",
          }}
        >
          <IconClose />
        </button>

        {loadError && (
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              textAlign: "center",
              color: "#fff",
              zIndex: 2,
            }}
          >
            <p style={{ marginBottom: 12, fontSize: ".9rem" }}>Couldn&apos;t load this video.</p>
            <button
              onClick={() => setReloadKey((k) => k + 1)}
              className="btn btn-primary"
              style={{ fontSize: ".85rem" }}
            >
              Try again
            </button>
          </div>
        )}

        {!loadError && !ready && (
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: 120,
              textAlign: "center",
              color: "#fff",
              zIndex: 2,
            }}
          >
            <style>{`@keyframes spk-spin { to { transform: rotate(360deg); } }`}</style>
            <div
              style={{
                width: 56,
                height: 56,
                margin: "0 auto 12px",
                borderRadius: "50%",
                border: "4px solid rgba(255,255,255,.2)",
                borderTopColor: "#fff",
                animation: "spk-spin .9s linear infinite",
              }}
            />
            <p style={{ fontSize: ".8rem", color: "rgba(255,255,255,.8)" }}>Loading...</p>
          </div>
        )}

        {!loadError && ready && !playing && (
          <button
            onClick={togglePlay}
            aria-label="Play"
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: 72,
              height: 72,
              borderRadius: "50%",
              border: "none",
              background: "rgba(10,13,18,.45)",
              color: "#fff",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 2,
            }}
          >
            <IconPlay size={30} />
          </button>
        )}

        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            background: "linear-gradient(to top, rgba(0,0,0,.55), transparent)",
            padding: "28px 10px 10px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            opacity: controlsVisible ? 1 : 0,
            pointerEvents: controlsVisible ? "auto" : "none",
            transition: "opacity .2s ease",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button
              onClick={togglePlay}
              disabled={!ready}
              aria-label={playing ? "Pause" : "Play"}
              style={{ ...iconButtonStyle(34), opacity: ready ? 1 : .4, cursor: ready ? "pointer" : "default" }}
            >
              {playing ? <IconPause /> : <IconPlay size={18} />}
            </button>

            <button onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"} style={iconButtonStyle(34)}>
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
              className="player-volume"
              style={{ width: 60, accentColor: "#fff", flexShrink: 0 }}
            />

            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0, padding: "0 6px" }}>
              <span style={{ fontSize: ".72rem", fontWeight: 700, color: "#fff", flexShrink: 0, width: 38 }}>
                {formatTime(currentTime)}
              </span>
              <div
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
                style={{
                  position: "relative",
                  flex: 1,
                  height: 6,
                  borderRadius: 999,
                  background: "rgba(255,255,255,.25)",
                  cursor: "pointer",
                }}
              >
                <div
                  style={{
                    width: `${progressPct}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: "#fff",
                  }}
                />
                {hoverRatio !== null && (
                  <>
                    <div
                      style={{
                        position: "absolute",
                        top: "50%",
                        left: `${hoverRatio * 100}%`,
                        transform: "translate(-50%, -50%)",
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        background: "#fff",
                        boxShadow: "0 0 0 3px rgba(255,255,255,.3)",
                        pointerEvents: "none",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        bottom: "calc(100% + 8px)",
                        left: `${hoverRatio * 100}%`,
                        transform: "translateX(-50%)",
                        background: "rgba(0,0,0,.85)",
                        color: "#fff",
                        fontSize: ".72rem",
                        fontWeight: 700,
                        padding: "3px 7px",
                        borderRadius: 5,
                        pointerEvents: "none",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {formatTime(hoverRatio * duration)}
                    </div>
                  </>
                )}
              </div>
              <span
                style={{
                  fontSize: ".72rem",
                  fontWeight: 700,
                  color: "#fff",
                  flexShrink: 0,
                  width: 44,
                  textAlign: "right",
                }}
              >
                -{formatTime(duration - currentTime)}
              </span>
            </div>

            <button
              onClick={cyclePlaybackRate}
              aria-label="Playback speed"
              style={{ ...iconButtonStyle(34), fontSize: ".72rem", fontWeight: 700 }}
            >
              {playbackRate}x
            </button>
            <button onClick={toggleFullscreen} aria-label="Fullscreen" style={iconButtonStyle(34)}>
              <IconMaximize />
            </button>
          </div>
          <div style={{ fontSize: ".78rem", color: "rgba(255,255,255,.75)", fontWeight: 600 }}>{title}</div>
        </div>
      </div>
    </div>
  );
}
