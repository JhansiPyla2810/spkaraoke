"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const I = (d: string) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const ITEMS = [
  { href: "/admin/subscriptions", label: "Subscribers", icon: I("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8") },
  { href: "/admin/events", label: "Events & links", icon: I("M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z") },
  { href: "/admin/devices", label: "Devices", icon: I("M4 5h16v11H4zM8 20h8M12 16v4") },
  { href: "/admin/overlaps", label: "Shared use", icon: I("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6") },
  { href: "/admin/recordings", label: "Recordings", icon: I("M12 12m-3 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z") },
  { href: "/admin/diagnostics", label: "App diagnostics", icon: I("M22 12h-4l-3 9L9 3l-3 9H2") },
  { href: "/admin/songs", label: "Songs health", icon: I("M9 18V6l11-2v12M6.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z") },
];

export default function AdminNavLinks() {
  const path = usePathname();
  return (
    <>
      {ITEMS.map((it) => (
        <Link key={it.href} href={it.href} className={`spk-navitem${path === it.href || path.startsWith(it.href + "/") ? " on" : ""}`} title={it.label}>
          {it.icon}
          <span className="spk-lbl">{it.label}</span>
        </Link>
      ))}
    </>
  );
}
