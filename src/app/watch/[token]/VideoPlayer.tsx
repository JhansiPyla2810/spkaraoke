"use client";

import { useEffect, useRef, useState } from "react";
import { cleanTitle } from "@/components/LibraryBrowser";
import { PLAYER_CSS } from "@/components/playerCss";
import { SESSION_LOCKED_EVENT } from "./SessionGate";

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

export default function VideoPlayer({
  streamUrl,
  title,
  clientName,
  expiresAt,
  onClose,
}: {
  streamUrl: string;
  title: string;
  clientName: string;
  expiresAt: number;
  onClose: () => void;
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
  const [loadProgress, setLoadProgress] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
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

  // Watermark alignment: in the normal (cover) mode the video always fills
  // the frame edge-to-edge, so top-left of the container IS top-left of the
  // video — no math needed. In fullscreen we switch to "contain" (so the
  // video isn't cropped at large size), which can letterbox; there we
  // measure the real rendered video box and offset the watermark to match.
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
    // Video metadata (and so videoWidth/videoHeight) may not have loaded
    // yet at the moment fullscreen is entered — recompute once it has.
    video.addEventListener("loadedmetadata", update);
    return () => {
      window.removeEventListener("resize", update);
      video.removeEventListener("loadedmetadata", update);
    };
  }, [isFullscreen, duration]);

  // Download the whole video into memory before it's playable, instead of
  // streaming it live — so once it starts, a network drop mid-song (e.g.
  // on stage) can't interrupt playback. Progress is shown to the viewer;
  // the video stays paused until this finishes and they tap play.
  useEffect(() => {
    setLoadProgress(0);
    setLoadError(false);
    setBlobUrl(null);

    const xhr = new XMLHttpRequest();
    xhr.open("GET", streamUrl);
    xhr.responseType = "blob";
    xhr.onprogress = (e) => {
      if (e.lengthComputable) setLoadProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        setBlobUrl(URL.createObjectURL(xhr.response));
      } else if (xhr.status === 409) {
        // This tab/device has been superseded — let SessionGate react
        // immediately instead of showing a generic "couldn't load" error.
        window.dispatchEvent(new Event(SESSION_LOCKED_EVENT));
      } else {
        setLoadError(true);
      }
    };
    xhr.onerror = () => setLoadError(true);
    xhr.send();

    return () => xhr.abort();
  }, [streamUrl, reloadKey]);

  useEffect(() => {
    return () => {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [blobUrl]);

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || !blobUrl) return;
    if (video.paused) {
      video.play();
      showControls();
      // On phones, go straight to fullscreen the first time they hit play
      // — no need for a second tap. Checked via the shorter viewport edge
      // so it's correct in both portrait and landscape.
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
          ref={videoRef}
          src={blobUrl ?? undefined}
          playsInline
          className="pl-video"
          style={{ objectFit: isFullscreen ? "contain" : "cover" }}
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />

        <div className="pl-wm" style={{ top: watermarkInset.top + 10, left: watermarkInset.left + 10 }}>
          <div className="l1">Temporary access for {clientName}</div>
          <div className="l1">expires {new Date(expiresAt).toLocaleString()}</div>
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

        {!loadError && !blobUrl && (
          <div className="pl-center">
            <div
              className="pl-ring"
              style={{ background: `conic-gradient(var(--accent-warm,#DDB062) ${loadProgress * 3.6}deg, rgba(255,255,255,.15) 0deg)` }}
            >
              <span>{loadProgress}%</span>
            </div>
            <p>Loading for offline playback…</p>
          </div>
        )}

        {!loadError && blobUrl && !playing && (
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
            <button className="pl-btn" onClick={togglePlay} disabled={!blobUrl} aria-label={playing ? "Pause" : "Play"}>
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
