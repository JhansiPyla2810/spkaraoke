"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";

// One look for every song library: the subscriber app's gallery and the
// event-link gallery both render this. Callers pass what differs (how a song
// opens, optional per-song action such as Download, which songs are "saved").

export type Video = { id: string; name: string; folderId?: string | null };
export type Folder = { id: string; name: string; parentId: string | null };
type Song = Video & { title: string; letter: string; hay: string };

// Drive file names are raw: ALL CAPS, lower case, underscores, YouTube leftovers.
// Show a tidy title; the original name stays in the tooltip and stays searchable.
const NOISE: RegExp[] = [
  /karaoke\s+(with\s+)?scrolling\s+lyrics/gi,
  /karaoke\s+video\s+lyrical/gi,
  /original\s+crystal\s+clear/gi,
  /karaoke\s+version/gi,
  /\bsatya\s+pyla\b/gi,
  /\bmmm\s+audios\b/gi,
  /\(?\b(2160|1440|1080|720|480|360|240)p\b\)?/gi,
  /eng\.?\s*&\s*हिंदी/gi,
  /\(\s*\)/g,
];
export function cleanTitle(name: string): string {
  let t = name.replace(/\.(mp4|webm|mkv|mov|m4v)$/i, "");
  t = t.replace(/\s_\s/g, " | ").replace(/_+/g, " ");
  for (const re of NOISE) t = t.replace(re, " ");
  t = t.replace(/\[\s*/g, "(").replace(/\s*\]/g, ")");
  const parts = t
    .split("|")
    .map((p) => p.replace(/[\s.,&-]+$/g, "").replace(/^[\s.,&-]+/g, "").replace(/\s{2,}/g, " ").trim())
    .filter(Boolean);
  t = parts.join(" · ") || name;
  const latin = t.replace(/[^A-Za-z]/g, "");
  if (latin && (latin === latin.toUpperCase() || latin === latin.toLowerCase())) {
    t = t.toLowerCase().replace(/(^|[\s(·-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  }
  return t;
}
const letterOf = (t: string) => {
  const c = t.trim().charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
};

export const Icon = {
  play: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z" />
    </svg>
  ),
  download: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 4v11" />
      <path d="m7 11 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  ),
  check: (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  ),
  alert: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 8v5" />
      <path d="M12 16.5v.01" />
      <path d="M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    </svg>
  ),
  left: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m15 5-7 7 7 7" />
    </svg>
  ),
  right: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m9 5 7 7-7 7" />
    </svg>
  ),
  stop: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <rect x="5" y="5" width="14" height="14" rx="2.5" />
    </svg>
  ),
  search: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  ),
  folder: (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  ),
  note: (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 18V6l11-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </svg>
  ),
};

function artFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `linear-gradient(${120 + ((h >> 4) % 90)}deg, hsl(${178 + (h % 40)} 38% 22%), hsl(${30 + ((h >> 8) % 30)} 42% 30%))`;
}

const RECENT_KEY = "spk.recent";
const RECENT_MAX = 8;


function Hl({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const lo = text.toLowerCase();
  const out: React.ReactNode[] = [];
  let i = 0;
  for (let k = 0; k < 50; k++) {
    const j = lo.indexOf(q, i);
    if (j < 0) break;
    if (j > i) out.push(text.slice(i, j));
    out.push(<mark key={j} className="spk-hl">{text.slice(j, j + q.length)}</mark>);
    i = j + q.length;
  }
  out.push(text.slice(i));
  return <>{out}</>;
}

function SongRow({ song, onOpen, action, q = "" }: { song: Song; onOpen: (v: Video) => void; action?: React.ReactNode; q?: string }) {
  return (
    <li className="spk-row">
      <button type="button" className="spk-rowmain" onClick={() => onOpen(song)} aria-label={`Play ${song.title}`} title={song.name}>
        <span className="spk-rplay">{Icon.play}</span>
        <span className="spk-rtitle"><Hl text={song.title} q={q} /></span>
        <span className="spk-rhint">Play</span>
      </button>
      {action}
    </li>
  );
}

function Tile({ song, onOpen, saved, q = "" }: { song: Song; onOpen: (v: Video) => void; saved: boolean; q?: string }) {
  return (
    <button type="button" className="spk-tile" onClick={() => onOpen(song)} title={song.name}>
      <span className="spk-tart" style={{ background: artFor(song.name) }}>
        <span className="spk-tnote">{Icon.note}</span>
        <span className="spk-tplay">{Icon.play}</span>
        {saved && <span className="spk-tsaved">{Icon.check}</span>}
      </span>
      <span className="spk-ttitle"><Hl text={song.title} q={q} /></span>
    </button>
  );
}

// Horizontal shelf with left/right arrows instead of a scrollbar.
function Rail({ title, children }: { title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (dir: -1 | 1) => ref.current?.scrollBy({ left: dir * Math.max(240, ref.current.clientWidth * 0.8), behavior: "smooth" });
  const canScroll = edge.left || edge.right;
  return (
    <section className="spk-shelf">
      <div className="spk-shelfhead">
        <h2>{title}</h2>
        {canScroll && (
          <div className="spk-arrows">
            <button type="button" className="spk-arrow" aria-label="Scroll left" disabled={!edge.left} onClick={() => go(-1)}>
              {Icon.left}
            </button>
            <button type="button" className="spk-arrow" aria-label="Scroll right" disabled={!edge.right} onClick={() => go(1)}>
              {Icon.right}
            </button>
          </div>
        )}
      </div>
      <div className="spk-rail" ref={ref} onScroll={measure}>
        {children}
      </div>
    </section>
  );
}

const GALLERY_CSS = `
.spk-hero{ display:flex; align-items:flex-end; justify-content:space-between; gap:16px; flex-wrap:wrap; margin-bottom:16px; }
.spk-kicker{ margin:0 0 8px; font:700 .72rem var(--spk-font); letter-spacing:.16em; text-transform:uppercase; color:var(--accent-warm); }
.spk-hero h1{ margin:0; font:700 clamp(2rem,4.2vw,3.1rem)/1.06 var(--spk-font); letter-spacing:-.03em; }
.spk-stats{ display:flex; gap:10px; flex-wrap:wrap; }
.spk-stat{ padding:8px 16px; border-radius:14px; background:var(--surface); border:1px solid var(--line); font:500 .8rem var(--spk-font); color:var(--muted); }
.spk-stat b{ display:block; color:var(--ink); font:700 1.15rem var(--spk-font); }

.spk-top{ position:sticky; top:0; z-index:8; padding:6px 0 6px; margin:0; background:linear-gradient(var(--bg) 82%, transparent); }
.spk-searchbig{ position:relative; color:var(--muted); }
.spk-searchbig svg{ position:absolute; left:20px; top:50%; transform:translateY(-50%); pointer-events:none; }
.spk-searchbig input{ width:100%; background:var(--surface); border:1px solid var(--line); color:var(--ink); padding:18px 64px 18px 56px;
  border-radius:20px; font:500 1.05rem var(--spk-font); outline:none; transition:border-color .15s, box-shadow .15s; }
.spk-searchbig input:focus{ border-color:var(--accent); box-shadow:0 0 0 4px color-mix(in srgb, var(--accent) 20%, transparent); }
.spk-searchbig kbd{ position:absolute; right:18px; top:50%; transform:translateY(-50%); font:700 .75rem var(--spk-font); color:var(--muted);
  border:1px solid var(--line); border-radius:8px; padding:3px 9px; background:var(--surface2); }
.spk-tabs{ display:flex; gap:6px; margin-top:10px; padding:10px 0; flex-wrap:wrap; align-items:center; }
.spk-tab{ border:0; background:transparent; color:var(--muted); padding:8px 16px; border-radius:999px; font:600 .85rem var(--spk-font); cursor:pointer; transition:all .15s; }
.spk-tab:hover{ color:var(--ink); }
.spk-tab[aria-pressed="true"]{ background:var(--ink); color:var(--bg); }
.spk-found{ white-space:nowrap; color:var(--muted); font:500 .8rem var(--spk-font); }
.spk-az{ display:flex; flex-wrap:wrap; gap:2px; margin-top:4px; }
.spk-az button{ min-width:30px; height:30px; padding:0 6px; border:0; border-radius:8px; background:transparent; color:var(--muted); font:700 .78rem var(--spk-font); cursor:pointer; transition:all .12s; }
.spk-az button:hover:not(:disabled){ background:var(--surface2); color:var(--ink); }
.spk-az button[aria-pressed="true"]{ background:var(--brand-gradient); color:var(--accent-ink); }
.spk-az button:disabled{ opacity:.25; cursor:default; }

.spk-shelf{ margin:14px 0 6px; padding:0; border:0; }
.spk-shelf h2{ margin:0 0 10px; font:700 .9rem var(--spk-font); letter-spacing:.02em; display:flex; align-items:center; gap:8px; }
.spk-shelf h2 small{ color:var(--muted); font-weight:500; }
.spk-rail{ display:flex; gap:14px; overflow-x:auto; padding:2px 2px 6px; scroll-snap-type:x proximity; scrollbar-width:none; -ms-overflow-style:none; }
.spk-rail::-webkit-scrollbar{ display:none; }
.spk-shelfhead{ display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:10px; }
.spk-shelfhead h2{ margin:0 !important; }
.spk-arrows{ display:flex; gap:8px; }
.spk-arrow{ width:34px; height:34px; border-radius:50%; border:1px solid var(--line); background:var(--surface); color:var(--ink); display:flex; align-items:center; justify-content:center; cursor:pointer; transition:all .15s; }
.spk-arrow:hover:not(:disabled){ border-color:var(--accent); color:var(--accent); }
.spk-arrow:disabled{ opacity:.35; cursor:default; }
.spk-tile{ flex:none; width:190px; align-self:flex-start; display:flex; flex-direction:column; justify-content:flex-start; align-items:stretch; text-align:left; background:none; border:0; padding:0; color:var(--ink); cursor:pointer; scroll-snap-align:start; }
.spk-tart{ position:relative; display:block; aspect-ratio:16/10; border-radius:14px; overflow:hidden; color:#fff; transition:transform .2s, box-shadow .2s; }
.spk-tile:hover .spk-tart{ transform:translateY(-3px); box-shadow:0 18px 30px -18px rgba(0,0,0,.8); }
.spk-tnote{ position:absolute; inset:0; display:flex; align-items:center; justify-content:center; opacity:.18; }
.spk-tplay{ position:absolute; right:10px; bottom:10px; width:34px; height:34px; border-radius:50%; background:var(--brand-gradient); color:var(--accent-ink);
  display:flex; align-items:center; justify-content:center; padding-left:2px; opacity:0; transform:translateY(6px); transition:all .2s; }
.spk-tile:hover .spk-tplay, .spk-tile:focus-visible .spk-tplay{ opacity:1; transform:none; }
.spk-tsaved{ position:absolute; left:8px; top:8px; width:22px; height:22px; border-radius:50%; background:rgba(0,0,0,.6); color:#6fd6a0; display:flex; align-items:center; justify-content:center; }
.spk-ttitle{ display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; margin-top:9px; font:600 .88rem/1.3 var(--spk-font); height:2.6em; }

.spk-list{ list-style:none; margin:0; padding:0; }
.spk-letter{ position:sticky; top:132px; z-index:2; margin:10px 0 0; padding:4px 4px; font:700 1.5rem var(--spk-font); color:var(--accent-warm); }
.spk-row{ display:flex; align-items:center; gap:8px; border-radius:16px; transition:background .12s; }
.spk-row:hover, .spk-row:focus-within{ background:var(--surface); }
.spk-rowmain{ flex:1; min-width:0; display:flex; align-items:center; gap:14px; padding:12px 10px; background:none; border:0; color:var(--ink); text-align:left; cursor:pointer; border-radius:16px; }
.spk-rowmain:focus-visible{ outline:2px solid var(--accent); outline-offset:-2px; }
.spk-rplay{ flex:none; width:42px; height:42px; border-radius:50%; display:flex; align-items:center; justify-content:center; padding-left:2px;
  background:color-mix(in srgb, var(--accent) 16%, var(--surface2)); color:var(--accent); transition:all .15s; }
.spk-row:hover .spk-rplay, .spk-rowmain:focus-visible .spk-rplay{ background:var(--brand-gradient); color:var(--accent-ink); }
.spk-rtitle{ flex:1; min-width:0; font:600 1.1rem var(--spk-font); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.spk-rhint{ flex:none; font:700 .72rem var(--spk-font); letter-spacing:.08em; text-transform:uppercase; color:var(--accent); opacity:0; transform:translateX(-4px); transition:all .15s; }
.spk-row:hover .spk-rhint, .spk-rowmain:focus-visible .spk-rhint{ opacity:1; transform:none; }
.spk-rsaved{ flex:none; display:inline-flex; align-items:center; gap:4px; font:700 .7rem var(--spk-font); color:#4fc78a; letter-spacing:.04em; text-transform:uppercase; }
.spk-dl{ flex:none; height:36px; margin-right:8px; padding:0 14px 0 12px; border-radius:999px; display:inline-flex; align-items:center; gap:8px;
  border:1px solid var(--line); background:transparent; color:var(--ink); font:700 .78rem var(--spk-font); cursor:pointer; transition:all .15s; white-space:nowrap; }
.spk-dl:hover:not(:disabled){ border-color:var(--accent); color:var(--accent); background:color-mix(in srgb, var(--accent) 10%, transparent); }
.spk-dl:disabled{ cursor:default; }
.spk-dl-ok{ color:#4fc78a; border-color:color-mix(in srgb, #4fc78a 40%, var(--line)); background:color-mix(in srgb, #4fc78a 10%, transparent); }
.spk-dl-bad{ color:#e0675c; border-color:color-mix(in srgb, #e0675c 45%, var(--line)); }
.spk-stop{ flex:none; height:36px; margin-right:8px; margin-left:-2px; padding:0 13px 0 11px; border-radius:999px; display:inline-flex; align-items:center; gap:7px;
  border:1px solid var(--line); background:transparent; color:var(--muted); font:700 .78rem var(--spk-font); cursor:pointer; transition:all .15s; }
.spk-stop:hover{ color:#e0675c; border-color:#e0675c; background:color-mix(in srgb, #e0675c 10%, transparent); }
.spk-ring{ --p:0; width:16px; height:16px; border-radius:50%; position:relative; flex:none;
  background:conic-gradient(var(--accent) calc(var(--p) * 1%), var(--line) 0); }
.spk-ring::before{ content:""; position:absolute; inset:3px; border-radius:50%; background:var(--bg); }
.spk-empty{ text-align:center; padding:72px 16px; color:var(--muted); }
.spk-empty strong{ display:block; color:var(--ink); font:600 1.25rem var(--spk-font); margin-bottom:6px; }
.spk-more{ height:1px; }
.spk-right{ margin-left:auto; display:flex; align-items:center; gap:14px; flex-wrap:wrap; justify-content:flex-end; }
.spk-view{ display:inline-flex; flex:none; gap:2px; padding:3px; border-radius:999px; background:var(--surface); border:1px solid var(--line); }
.spk-view button{ border:0; background:transparent; color:var(--muted); padding:6px 14px; border-radius:999px; font:600 .78rem var(--spk-font); cursor:pointer; }
.spk-view button[aria-pressed="true"]{ background:var(--ink); color:var(--bg); }
.spk-hl{ background:rgba(255,200,60,.4); color:inherit; border-radius:3px; padding:0 1px; }
.spk-fhead{ display:flex; align-items:center; gap:16px; margin:8px 0 18px; padding:14px 18px; background:var(--surface); border:1px solid var(--line, rgba(128,128,128,.25)); border-radius:20px; }
.spk-fback{ flex:none; width:46px; height:46px; border-radius:50%; border:0; cursor:pointer; display:grid; place-items:center; background:var(--ink); color:var(--bg, #fff); }
.spk-fback:hover{ opacity:.85; }
.spk-ftext{ min-width:0; }
.spk-ftrail{ display:flex; flex-wrap:wrap; align-items:center; gap:4px; font:600 .8rem var(--spk-font); color:var(--muted); }
.spk-ftrail button{ border:0; background:transparent; color:var(--muted); font:inherit; cursor:pointer; padding:0; text-decoration:underline; text-underline-offset:3px; }
.spk-ftrail button:hover{ color:var(--ink); }
.spk-ftrail i{ font-style:normal; }
.spk-fname{ margin:2px 0 0; font:800 1.5rem/1.15 var(--spk-font); color:var(--ink); overflow-wrap:anywhere; }
.spk-chips{ display:flex; flex-wrap:wrap; gap:8px; margin:8px 0 18px; }
.spk-chip{ border:1px solid var(--line, rgba(128,128,128,.3)); background:var(--surface); color:var(--ink); font:600 .9rem var(--spk-font); padding:9px 16px; border-radius:999px; cursor:pointer; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.spk-chip:hover{ border-color:var(--ink); }
.spk-chip[aria-pressed="true"]{ background:var(--ink); color:var(--bg, #fff); border-color:var(--ink); cursor:default; }
.spk-crumbs{ display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin:6px 0 14px; font:600 .9rem var(--spk-font); }
.spk-crumbs button{ border:0; background:transparent; color:var(--muted); font:inherit; cursor:pointer; padding:4px 8px; border-radius:8px; }
.spk-crumbs button:hover{ color:var(--ink); background:var(--surface); }
.spk-crumbs .cur{ color:var(--ink); padding:4px 8px; }
.spk-crumbs .spk-back{ background:var(--surface); color:var(--ink); border:1px solid var(--line, rgba(128,128,128,.3)); font-weight:700; padding:7px 16px; margin-right:8px; border-radius:999px; display:inline-flex; gap:6px; align-items:center; }
.spk-crumbs .spk-here{ font:800 1.15rem var(--spk-font); color:var(--ink); padding:4px 6px; }
.spk-crumbs .spk-back:hover{ background:var(--line, rgba(128,128,128,.2)); }
.spk-crumbs i{ font-style:normal; color:var(--muted); }
.spk-folders{ display:grid; grid-template-columns:repeat(auto-fill,minmax(230px,1fr)); gap:12px; margin:4px 0 22px; padding:0; list-style:none; }
.spk-folder{ display:flex; align-items:center; gap:14px; width:100%; padding:16px 18px; border-radius:18px; border:1px solid var(--line); background:var(--surface); color:var(--ink);
  font-family:var(--spk-font); text-align:left; cursor:pointer; transition:transform .15s, border-color .15s, background .15s; }
.spk-folder[aria-current="true"]{ border-color:var(--accent); background:color-mix(in srgb, var(--accent) 14%, var(--surface)); box-shadow:0 0 0 2px var(--accent) inset; }
.spk-folder:hover{ transform:translateY(-2px); border-color:var(--accent); background:var(--surface2); }
.spk-folder .ficon{ flex:none; width:48px; height:48px; border-radius:14px; display:flex; align-items:center; justify-content:center; background:var(--brand-gradient); color:var(--accent-ink); }
.spk-folder b{ display:block; font:700 1rem var(--spk-font); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.spk-folder small{ display:block; margin-top:2px; font:500 .78rem var(--spk-font); color:var(--muted); }
.spk-folder .fmeta{ min-width:0; }
.spk-subhead{ margin:6px 0 10px; font:700 .72rem var(--spk-font); letter-spacing:.14em; text-transform:uppercase; color:var(--muted); }
@media (max-width:640px){ .spk-rhint{ display:none; } .spk-dl-text{ display:none; } .spk-dl{ padding:0 11px; } .spk-rsaved{ display:none; } .spk-letter{ top:190px; } }
@media (prefers-reduced-motion: reduce){ .spk-tart,.spk-tplay,.spk-rplay{ transition:none; } }
`;

const PAGE_SIZE = 150;

export default function LibraryBrowser({
  videos,
  folders,
  onOpen,
  recentKey,
  savedIds,
  renderAction,
  kicker = "Your library",
  title = "Find your next song",
}: {
  videos: Video[];
  /** Sub-folders of the library, if the Drive folder has any. */
  folders?: Folder[];
  onOpen: (v: Video) => void;
  /** localStorage key for "Continue singing" (kept separate per product). */
  recentKey: string;
  /** Present only where songs can be saved offline; turns on the Saved tab/count. */
  savedIds?: ReadonlySet<string>;
  renderAction?: (v: Video) => React.ReactNode;
  kicker?: string;
  title?: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "saved" | "recent">("all");
  const [letter, setLetter] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [view, setView] = useState<"folders" | "flat">("folders");
  const [path, setPath] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const hasSaved = !!savedIds;
  const hasFolders = !!folders?.length;

  // Clean titles, sorted once. ~6,000 songs, so this is memoised.
  const songs = useMemo<Song[]>(() => {
    return videos
      .map((v) => {
        const t = cleanTitle(v.name);
        return { ...v, title: t, letter: letterOf(t), hay: `${t} ${v.name}`.toLowerCase() };
      })
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }));
  }, [videos]);
  const byId = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const savedSongs = useMemo(() => (savedIds ? songs.filter((s) => savedIds.has(s.id)) : []), [songs, savedIds]);
  const recentSongs = useMemo(() => recent.map((id) => byId.get(id)).filter((s): s is Song => !!s), [recent, byId]);

  // Folder view applies only to the main tab with no search: searching always
  // looks through every folder.
  const inFolderMode = hasFolders && view === "folders" && filter === "all" && !query.trim();
  const folderById = useMemo(() => new Map((folders ?? []).map((f) => [f.id, f])), [folders]);
  const childFolders = useMemo(
    () =>
      (folders ?? [])
        .filter((f) => f.parentId === path)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true })),
    [folders, path],
  );
  const rootCount = useMemo(() => songs.filter((s) => (s.folderId ?? null) === null).length, [songs]);
  // Songs under each folder, including every sub-folder below it.
  const folderCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of songs) {
      let id = s.folderId ?? null;
      for (let guard = 0; id && guard < 30; guard++) {
        m.set(id, (m.get(id) ?? 0) + 1);
        id = folderById.get(id)?.parentId ?? null;
      }
    }
    return m;
  }, [songs, folderById]);
  const crumbs = useMemo(() => {
    const out: Folder[] = [];
    let id = path;
    for (let guard = 0; id && guard < 30; guard++) {
      const f = folderById.get(id);
      if (!f) break;
      out.unshift(f);
      id = f.parentId;
    }
    return out;
  }, [path, folderById]);
  // One row of folder cards per level of the open path: the top-level folders,
  // then the open folder's sub-folders, and so on. The open one is highlighted.
  const folderLevels = useMemo(() => {
    const sortF = (a: Folder, b: Folder) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true });
    const parents: (string | null)[] = [null, ...crumbs.map((c) => c.id)];
    return parents
      .map((parent) => ({ parent, items: (folders ?? []).filter((f) => f.parentId === parent).sort(sortF) }))
      .filter((lv) => lv.items.length > 0);
  }, [folders, crumbs]);
  const scopeSongs = useMemo(
    () => (inFolderMode ? songs.filter((s) => (s.folderId ?? null) === path) : songs),
    [songs, inFolderMode, path],
  );
  const letterCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of scopeSongs) m.set(s.letter, (m.get(s.letter) ?? 0) + 1);
    return m;
  }, [scopeSongs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = filter === "saved" ? savedSongs : filter === "recent" ? recentSongs : scopeSongs;
    return base.filter((s) => (!q || s.hay.includes(q)) && (!letter || s.letter === letter));
  }, [scopeSongs, savedSongs, recentSongs, filter, query, letter]);
  const savedCount = savedSongs.length;
  const isHome = !query.trim() && !letter && filter === "all" && (!inFolderMode || path === null);

  useEffect(() => {
    // Read after mount so the server and first client render match.
    queueMicrotask(() => {
      try {
        const raw = JSON.parse(localStorage.getItem(recentKey) || "[]");
        if (Array.isArray(raw)) setRecent(raw.filter((x) => typeof x === "string").slice(0, RECENT_MAX));
      } catch {}
    });
  }, [recentKey]);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        localStorage.removeItem("spk.libview"); // old saved choice: "By folder" is the default again
        if (sessionStorage.getItem("spk.libview") === "flat") setView("flat");
      } catch {}
    });
  }, []);
  // ---- Back/forward: every navigation step lives in the URL hash + history ----
  const fromPop = useRef(false);
  const lastSnap = useRef<string | null>(null);
  const snapStr = `${path ?? ""}|${filter}|${view}|${letter ?? ""}|${query}`;
  const snapNoQ = `${path ?? ""}|${filter}|${view}|${letter ?? ""}`;
  const hashOf = () => {
    const sp = new URLSearchParams();
    if (path) sp.set("p", path);
    if (filter !== "all") sp.set("f", filter);
    if (view === "flat") sp.set("v", "flat");
    if (letter) sp.set("l", letter);
    if (query) sp.set("q", query);
    const h = sp.toString();
    return h ? `#${h}` : "";
  };
  useEffect(() => {
    if (lastSnap.current === null) {
      lastSnap.current = snapStr;
      return;
    }
    if (fromPop.current) {
      fromPop.current = false;
      lastSnap.current = snapStr;
      return;
    }
    if (lastSnap.current === snapStr) return;
    const prevNoQ = lastSnap.current.split("|").slice(0, 4).join("|");
    const url = window.location.pathname + window.location.search + hashOf();
    const keep = { ...(window.history.state || {}), scrollY: window.scrollY, vc: visibleCount };
    if (prevNoQ === snapNoQ) {
      window.history.replaceState(keep, "", url); // typing: don't flood history
    } else {
      window.history.replaceState(keep, "", window.location.href);
      window.history.pushState({ lib: 1 }, "", url);
    }
    lastSnap.current = snapStr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapStr]);
  useEffect(() => {
    const parse = () => {
      const sp = new URLSearchParams(window.location.hash.slice(1));
      return {
        p: sp.get("p"), f: (sp.get("f") as "saved" | "recent" | null) ?? "all",
        v: sp.get("v") === "flat" ? ("flat" as const) : ("folders" as const),
        l: sp.get("l"), q: sp.get("q") ?? "",
      };
    };
    const apply = (h: ReturnType<typeof parse>) => {
      const key = `${h.p ?? ""}|${h.f}|${h.v}|${h.l ?? ""}|${h.q}`;
      fromPop.current = key !== lastSnap.current;
      setPath(h.p); setFilter(h.f === "saved" || h.f === "recent" ? h.f : "all"); setView(h.v);
      setLetter(h.l); setQuery(h.q);
    };
    const onPop = (e: PopStateEvent) => {
      if (e.state?.player) return; // the video player handles its own entry
      apply(parse());
      const st = e.state || {};
      setVisibleCount(Math.max(PAGE_SIZE, st.vc || PAGE_SIZE));
      const y = st.scrollY || 0;
      requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
    };
    const onReset = () => { fromPop.current = false; setPath(null); setLetter(null); setQuery(""); setFilter("all"); setVisibleCount(PAGE_SIZE); window.scrollTo({ top: 0 }); };
    window.addEventListener("popstate", onPop);
    window.addEventListener("spk:library-reset", onReset);
    if (window.location.hash.length > 1) {
      queueMicrotask(() => apply(parse()));
    }
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("spk:library-reset", onReset);
    };
  }, []);
  const chooseView = (v: "folders" | "flat") => {
    setView(v);
    setPath(null);
    setLetter(null);
    setVisibleCount(PAGE_SIZE);
    try {
      sessionStorage.setItem("spk.libview", v);
    } catch {}
  };
  const openSong = (v: Video) => {
    setRecent((prev) => {
      const next = [v.id, ...prev.filter((id) => id !== v.id)].slice(0, RECENT_MAX);
      try {
        localStorage.setItem(recentKey, JSON.stringify(next));
      } catch {}
      return next;
    });
    onOpen(v);
  };

  // "/" jumps to search, like most catalogues.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const visible = filtered.slice(0, visibleCount);

  // Load the next chunk as the user nears the bottom (no button to hunt for).
  useEffect(() => {
    const node = moreRef.current;
    if (!node || visibleCount >= filtered.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setVisibleCount((c) => c + PAGE_SIZE);
      },
      { rootMargin: "600px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [visibleCount, filtered.length]);

  const resetView = () => setVisibleCount(PAGE_SIZE);

  return (
    <div className="spk-lib">
      <style>{GALLERY_CSS}</style>

      <header className="spk-hero">
        <div>
          <p className="spk-kicker">{kicker}</p>
          <h1>{title}</h1>
        </div>
        <div className="spk-stats">
          <div className="spk-stat">
            <b>{videos.length.toLocaleString()}</b>songs
          </div>
          {hasSaved && (
            <div className="spk-stat">
              <b>{savedCount}</b>saved offline
            </div>
          )}
        </div>
      </header>

      <div className="spk-top">
        <label className="spk-searchbig">
          {Icon.search}
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              resetView();
            }}
            placeholder="Search by song name"
            aria-label="Search songs"
          />
          {!query && <kbd>/</kbd>}
        </label>
        <div className="spk-tabs" role="group" aria-label="Show">
          <button type="button" className="spk-tab" aria-pressed={filter === "all"} onClick={() => { setFilter("all"); resetView(); }}>
            All songs
          </button>
          {hasSaved && (
            <button type="button" className="spk-tab" aria-pressed={filter === "saved"} onClick={() => { setFilter("saved"); resetView(); }}>
              Saved offline{savedCount ? ` · ${savedCount}` : ""}
            </button>
          )}
          <button type="button" className="spk-tab" aria-pressed={filter === "recent"} onClick={() => { setFilter("recent"); resetView(); }}>
            Recently played
          </button>
          <div className="spk-right">
            {!isHome && (
              <span className="spk-found">
                {filtered.length.toLocaleString()} {filtered.length === 1 ? "song" : "songs"}
              </span>
            )}
            {hasFolders && filter === "all" && (
              <div className="spk-view" role="group" aria-label="Library view">
                <button type="button" aria-pressed={view === "folders"} onClick={() => chooseView("folders")}>
                  By folder
                </button>
                <button type="button" aria-pressed={view === "flat"} onClick={() => chooseView("flat")}>
                  All songs
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="spk-az" role="group" aria-label="Jump to letter">
          <button type="button" aria-pressed={letter === null} onClick={() => { setLetter(null); resetView(); }}>
            All
          </button>
          {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ#"].map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={letter === l}
              disabled={!letterCounts.get(l)}
              title={letterCounts.get(l) ? `${letterCounts.get(l)} songs` : undefined}
              onClick={() => { setLetter(letter === l ? null : l); resetView(); }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {isHome && recentSongs.length > 0 && (
        <Rail title="Continue singing">
          {recentSongs.slice(0, 8).map((s) => (
            <Tile key={s.id} song={s} onOpen={openSong} saved={!!savedIds?.has(s.id)} q={query.trim().toLowerCase()} />
          ))}
        </Rail>
      )}

      {inFolderMode && !letter && (
        <>
          {folderLevels.map((lv, i) => (
            <div key={lv.parent ?? "root"}>
              {i > 0 && <p className="spk-subhead">Inside {crumbs[i - 1].name}</p>}
              <ul className="spk-folders">
                {i === 0 && rootCount > 0 && (
                  <li>
                    <button
                      type="button"
                      className="spk-folder"
                      aria-current={path === null ? "true" : undefined}
                      onClick={() => { setPath(null); setLetter(null); resetView(); }}
                    >
                      <span className="ficon">{Icon.note}</span>
                      <span className="fmeta">
                        <b>Not in a folder</b>
                        <small>{rootCount.toLocaleString()} {rootCount === 1 ? "song" : "songs"}</small>
                      </span>
                    </button>
                  </li>
                )}
                {lv.items.map((f) => {
                  const open = crumbs[i]?.id === f.id;
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        className="spk-folder"
                        aria-current={open ? "true" : undefined}
                        title={open ? "Close this folder" : undefined}
                        onClick={() => { setPath(open ? lv.parent : f.id); setLetter(null); resetView(); }}
                      >
                        <span className="ficon">{Icon.folder}</span>
                        <span className="fmeta">
                          <b title={f.name}>{f.name}</b>
                          <small>{(folderCounts.get(f.id) ?? 0).toLocaleString()} {(folderCounts.get(f.id) ?? 0) === 1 ? "song" : "songs"}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {folderLevels.length > 0 && filtered.length > 0 && <p className="spk-subhead">{path === null ? "Songs not in a folder" : `Songs in ${crumbs[crumbs.length - 1]?.name}`}</p>}
        </>
      )}

      {filtered.length === 0 && inFolderMode && childFolders.length > 0 ? null : filtered.length === 0 ? (
        <div className="spk-empty">
          <strong>
            {inFolderMode ? "This folder is empty" : filter === "saved" && !query ? "Nothing saved yet" : filter === "recent" && !query ? "Nothing played yet" : "No songs found"}
          </strong>
          {inFolderMode
            ? "No songs have been added here yet."
            : filter === "saved" && !query
            ? "Use the download button on any song to watch it without internet."
            : filter === "recent" && !query
              ? "Songs you play will show up here."
              : `Nothing matches "${query}"${letter ? ` under ${letter}` : ""}.`}
        </div>
      ) : (
        <>
          <ul className="spk-list">
            {visible.map((s, i) => (
              <Fragment key={s.id}>
                {filter === "all" && !query && !letter && (i === 0 || visible[i - 1].letter !== s.letter) && (
                  <li className="spk-letter" aria-hidden>
                    {s.letter}
                  </li>
                )}
                <SongRow song={s} onOpen={openSong} action={renderAction?.(s)} q={query.trim().toLowerCase()} />
              </Fragment>
            ))}
          </ul>
          {visibleCount < filtered.length && <div ref={moreRef} className="spk-more" />}
        </>
      )}
    </div>
  );
}
