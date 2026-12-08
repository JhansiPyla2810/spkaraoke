"use client";

import { useEffect } from "react";

const KEY = "spk.side";

// Collapse / expand button for the app's sidebar. Works on the DOM directly
// (a data attribute on .spk-app) so the server-rendered shell stays static.
export default function AppShellToggle() {
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "1") document.querySelector(".spk-app")?.setAttribute("data-collapsed", "1");
    } catch {}
  }, []);
  return (
    <button
      type="button"
      className="spk-collapse"
      aria-label="Collapse or expand the sidebar"
      title="Collapse / expand sidebar"
      onClick={(e) => {
        const app = (e.currentTarget as HTMLElement).closest(".spk-app");
        if (!app) return;
        const collapsed = app.getAttribute("data-collapsed") === "1";
        if (collapsed) app.removeAttribute("data-collapsed");
        else app.setAttribute("data-collapsed", "1");
        try {
          localStorage.setItem(KEY, collapsed ? "0" : "1");
        } catch {}
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="m15 5-7 7 7 7" />
      </svg>
    </button>
  );
}
