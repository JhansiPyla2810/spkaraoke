"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const WARN_MS = 60 * 60 * 1000; // start warning an hour before the end

// Forces the server to re-check expiry (and show the "expired" notice)
// as soon as the grant's expiry time passes, without the viewer needing
// to manually reload the tab. In the last hour it also shows a small
// "access ends in N min" banner so the end never comes as a surprise.
export default function AutoExpireWatcher({ expiresAt }: { expiresAt: number }) {
  const router = useRouter();
  const [minsLeft, setMinsLeft] = useState<number | null>(null);

  useEffect(() => {
    const msLeft = expiresAt - Date.now();
    if (msLeft <= 0) {
      router.refresh();
      return;
    }
    const timer = setTimeout(() => router.refresh(), Math.min(msLeft + 500, 2147483647));
    return () => clearTimeout(timer);
  }, [expiresAt, router]);

  useEffect(() => {
    function tick() {
      const left = expiresAt - Date.now();
      setMinsLeft(left > 0 && left <= WARN_MS ? Math.ceil(left / 60000) : null);
    }
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, [expiresAt]);

  if (minsLeft === null) return null;
  return (
    <div
      role="status"
      style={{
        margin: "0 0 18px",
        padding: "10px 16px",
        borderRadius: 12,
        fontSize: ".88rem",
        fontWeight: 700,
        background: "color-mix(in srgb, var(--accent-warm, #DDB062) 18%, transparent)",
        border: "1px solid color-mix(in srgb, var(--accent-warm, #DDB062) 45%, transparent)",
        color: "var(--ink)",
      }}
    >
      Your access ends in {minsLeft} minute{minsLeft === 1 ? "" : "s"}. Songs already playing will stop then.
    </div>
  );
}
