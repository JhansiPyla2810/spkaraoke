"use client";

import { appVideoUrl, appVideoInfoUrl, resolveAppVideoUrl } from "@/lib/appVideoSource";
import { useEffect, useMemo, useRef, useState } from "react";
import AppVideoPlayer from "./AppVideoPlayer";
import AccessEndedNotice from "@/components/AccessEndedNotice";
import LibraryBrowser, { Icon, type Folder, type Video } from "@/components/LibraryBrowser";
import { parseEnded, type EndedCode } from "@/lib/accessEnded";
import type { AppDownloadState } from "@/components/AppSignInLink";

// Only rendered when running inside the desktop app (the bridge exists).
// The actual download runs in the app's main process, so it keeps going if
// the user navigates away from this page.
function DownloadButton({ video, state }: { video: Video; state?: AppDownloadState }) {
  const status = state?.status;
  // The server caps how many new downloads one subscriber can start per month.
  const limitReached = status === "error" && state?.error === "download_limit";
  const pct = state?.total ? Math.floor(((state.done ?? 0) / state.total) * 100) : 0;
  const label =
    status === "complete"
      ? "Saved for offline"
      : status === "downloading"
        ? `Downloading ${pct}%`
        : status === "queued"
          ? "Waiting to download"
          : status === "error"
            ? limitReached
              ? "Download limit reached. You can still watch online."
              : "Download failed. Click to retry"
            : status === "blocked"
              ? "Needs a reconnect to the internet"
              : "Download for offline";
  const busy = status === "downloading" || status === "queued";
  const disabled = status === "complete" || busy || limitReached;
  const tone = status === "complete" ? "ok" : status === "error" || status === "blocked" ? "bad" : "idle";
  const short =
    status === "complete"
      ? "Saved"
      : status === "downloading"
        ? `${pct}%`
        : status === "queued"
          ? "Waiting"
          : limitReached
            ? "Limit reached"
            : status === "error"
              ? "Retry"
              : status === "blocked"
                ? "Reconnect"
                : "Download";
  return (
    <>
    <button
      type="button"
      className={`spk-dl spk-dl-${tone}`}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        window.spkApp?.download?.(video.id, video.name);
      }}
    >
      {status === "complete" ? (
        Icon.check
      ) : busy ? (
        <span className="spk-ring" style={{ ["--p" as string]: `${status === "queued" ? 8 : Math.max(pct, 6)}` }} />
      ) : tone === "bad" ? (
        Icon.alert
      ) : (
        Icon.download
      )}
      <span className="spk-dl-text">{short}</span>
    </button>
    {busy && (
      <button
        type="button"
        className="spk-stop"
        aria-label="Stop download"
        title="Stop download (you can resume later)"
        onClick={(e) => {
          e.stopPropagation();
          window.spkApp?.cancelDownload?.(video.id);
        }}
      >
        {Icon.stop}
        <span className="spk-dl-text">Stop</span>
      </button>
    )}
    </>
  );
}

// Only used by older app builds that can't receive pushed access changes.
const FALLBACK_SESSION_CHECK_INTERVAL_MS = 30000;

// Subscriber app gallery: the shared library look plus what only the app
// has - download buttons (the desktop bridge), and a session check so a
// suspend/revoke/expiry while the gallery is open gets noticed without a
// page reload. Stream URLs go against /api/app/stream, not /api/stream.
export default function AppVideoGallery({
  videos,
  folders,
  subscriberLabel,
  expiresAt,
  sessionToken,
  backendUrl,
}: {
  videos: Video[];
  folders?: Folder[];
  subscriberLabel: string;
  expiresAt: number;
  sessionToken: string;
  backendUrl: string;
}) {
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [sessionEnded, setSessionEnded] = useState(false);
  // Why access ended, once the server has told us (decides the message shown).
  const [endedCode, setEndedCode] = useState<EndedCode>("invalid_session");
  const [canDownload, setCanDownload] = useState(false);
  const [downloads, setDownloads] = useState<Record<string, AppDownloadState>>({});

  // Download buttons only exist inside the desktop app. Initial states come
  // from the app; live progress is pushed from its main process.
  useEffect(() => {
    const app = window.spkApp;
    if (!app?.download || !app.getDownloadStates || !app.onDownloadProgress) return;
    let cancelled = false;
    app.getDownloadStates().then((states) => {
      if (cancelled) return;
      setCanDownload(true);
      setDownloads(Object.fromEntries(states.map((s) => [s.videoId, s])));
    });
    const unsubscribe = app.onDownloadProgress((s) => setDownloads((prev) => ({ ...prev, [s.videoId]: s })));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const savedIds = useMemo(
    () => new Set(Object.values(downloads).filter((d) => d.status === "complete").map((d) => d.videoId)),
    [downloads],
  );

  // Newer app builds tell us the moment access changes (suspend/revoke/
  // resume/renew/sign-in elsewhere), so there is NO polling: we do a single
  // check per signal. Older builds without that signal keep a slow poll.
  const checkRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch(`${backendUrl}/api/app/session`, {
          headers: { Authorization: `Bearer ${sessionToken}` },
          cache: "no-store",
        });
        // Only a real "not valid" answer ends the session - a server hiccup
        // (5xx) or network blip must never sign someone out.
        // Access came back (e.g. a paused subscription was resumed): carry on.
        if (res.ok) setSessionEnded(false);
        if (res.status === 401) {
          const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
          setEndedCode(parseEnded(body.detail) ?? parseEnded(body.error) ?? "invalid_session");
          setSessionEnded(true);
          setActiveVideo(null);
        }
      } catch {
        // offline/network hiccup - don't log out just for a failed check
      }
    };
    checkRef.current = check;
    const onAccessChanged = window.spkApp?.onAccessChanged;
    if (onAccessChanged) return onAccessChanged(check);
    const interval = setInterval(check, FALLBACK_SESSION_CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [backendUrl, sessionToken]);

  if (sessionEnded) {
    return (
      <div style={{ padding: "60px 16px" }}>
        <AccessEndedNotice
          code={endedCode}
          action={
            <button type="button" className="btn btn-primary" onClick={() => (window.location.href = `/?ended=${endedCode}`)}>
              Back to start
            </button>
          }
        />
      </div>
    );
  }

  // Opening a video adds a history entry so Back closes the player instead of
  // leaving the library; closing with the X pops that entry again.
  const openActive = (v: Video) => {
    window.history.pushState({ ...(window.history.state || {}), player: 1 }, "", window.location.href);
    setActiveVideo(v);
  };
  const closeActive = () => {
    if (window.history.state?.player) window.history.back();
    else setActiveVideo(null);
  };
  useEffect(() => {
    const onPop = (e: PopStateEvent) => { if (!e.state?.player) setActiveVideo(null); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return (
    <div>
      <LibraryBrowser
        videos={videos}
        folders={folders}
        onOpen={openActive}
        recentKey="spk.recent"
        savedIds={canDownload ? savedIds : undefined}
        renderAction={canDownload ? (v) => <DownloadButton video={v} state={downloads[v.id]} /> : undefined}
      />

      {activeVideo && (
        <AppVideoPlayer
          getStreamUrl={(alt) => resolveAppVideoUrl(backendUrl, activeVideo.id, sessionToken, alt)}
          fallbackUrl={appVideoUrl(backendUrl, activeVideo.id, sessionToken)}
          infoUrl={appVideoInfoUrl(backendUrl, activeVideo.id, sessionToken)}
          title={activeVideo.name}
          subscriberLabel={subscriberLabel}
          expiresAt={expiresAt}
          onClose={closeActive}
          onSessionInvalid={() => {
            setActiveVideo(null);
            // Ask the server why, so the right message shows.
            checkRef.current().then(() => setSessionEnded(true));
          }}
        />
      )}
    </div>
  );
}
