"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// In the desktop app, the home page re-reads the person's access the moment
// the app is told it changed (paused, resumed, renewed...), so the page never
// shows a stale "signed in" / "paused" state. Renders nothing.
export default function AccessRefresher() {
  const router = useRouter();
  useEffect(() => {
    const subscribe = window.spkApp?.onAccessChanged;
    if (!subscribe) return;
    return subscribe(() => router.refresh());
  }, [router]);
  return null;
}
