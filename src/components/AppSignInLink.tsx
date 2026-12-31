"use client";

import { useState } from "react";

// Exposed only by the Electron app's preload bridge - undefined for every
// regular website visitor, so this component falls back to the normal
// anchor link whenever it's not present (belt-and-suspenders alongside the
// server-side isApp check from the request's user-agent).
export type AppDownloadState = {
  videoId: string;
  status: "queued" | "downloading" | "complete" | "error" | "blocked" | "idle";
  done?: number;
  total?: number;
  error?: string;
};

declare global {
  interface Window {
    spkApp?: {
      login: () => Promise<{ ok: boolean; error?: string }>;
      logout: () => Promise<{ ok: boolean }>;
      cancelLogin?: () => Promise<{ ok: boolean }>;
      download?: (videoId: string, title?: string) => Promise<{ ok: boolean; error?: string }>;
      cancelDownload?: (videoId: string) => Promise<{ ok: boolean }>;
      getDownloadStates?: () => Promise<AppDownloadState[]>;
      onDownloadProgress?: (cb: (state: AppDownloadState) => void) => () => void;
      openDownloads?: () => void;
      logIssue?: (kind: string, ok: boolean, detail: Record<string, unknown>) => void;
      getVersion?: () => Promise<{ version: string | null }>;
      // Newer app builds push "your access changed" here; older ones lack it.
      onAccessChanged?: (cb: () => void) => () => void;
    };
  }
}

// Same nav/hero "Get Access" spot, with three states:
// - regular website visitor: unchanged anchor scroll to #contact.
// - in the app, not signed in: a real sign-in trigger - opens the system
//   browser for Google sign-in, and on success the app's own window
//   navigates itself back to this same homepage (now signed in).
// - in the app, signed in: a plain link into the video gallery - signing
//   in only ever lands back on the homepage, never forces the gallery, so
//   this is the one explicit way in and the gallery always has a way back
//   out to here too (see AppPlayerPage's "Home" link).
export default function AppSignInLink({
  isApp,
  signedIn,
  sessionToken,
  fallbackHref,
  fallbackLabel,
  className,
  accessPausedLabel,
}: {
  isApp: boolean;
  signedIn: boolean;
  sessionToken?: string;
  // Set when the person is still signed in but their subscription is paused
  // or has ended: instead of a misleading "Sign in" button, say where they stand.
  accessPausedLabel?: string;
  fallbackHref: string;
  fallbackLabel: React.ReactNode;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "opening" | "error">("idle");

  if (!isApp) {
    return (
      <a className={className} href={fallbackHref}>
        {fallbackLabel}
      </a>
    );
  }

  if (signedIn) {
    return (
      <a className={className} href={`/app-player?token=${encodeURIComponent(sessionToken ?? "")}`}>
        Access karaoke videos
      </a>
    );
  }

  if (accessPausedLabel) {
    return (
      <span className={className} style={{ opacity: 0.85, cursor: "default" }}>
        {accessPausedLabel}
      </span>
    );
  }

  async function handleClick() {
    if (!window.spkApp) return;
    setState("opening");
    const result = await window.spkApp.login();
    setState(result.ok || result.error === "cancelled" ? "idle" : "error");
  }

  if (state === "opening") {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className={className} style={{ cursor: "default", opacity: 0.9 }}>
          Finish signing in in your browser…
        </span>
        <button
          type="button"
          onClick={() => window.spkApp?.cancelLogin?.()}
          style={{ background: "transparent", border: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", font: "inherit", opacity: 0.8 }}
        >
          Cancel
        </button>
      </span>
    );
  }

  return (
    <button type="button" className={className} onClick={handleClick}>
      {state === "error" ? "Couldn't sign in - try again" : "Sign in"}
    </button>
  );
}
