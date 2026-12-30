"use client";

import { useEffect, useState } from "react";
import "./AppSignInLink";

// Small muted "App v1.0.x" line, shown only inside the desktop app
// (older builds have no getVersion and show nothing).
export default function AppVersionLabel() {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    const f = window.spkApp?.getVersion;
    if (!f) return;
    f().then((r) => setV(r?.version ?? null)).catch(() => {});
  }, []);
  if (!v) return null;
  return <div style={{ fontSize: 11, opacity: 0.5, padding: "8px 14px" }}>App v{v}</div>;
}
