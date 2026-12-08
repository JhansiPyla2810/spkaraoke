import type { ReactNode } from "react";
import AppShellToggle from "./AppShellToggle";

// The sidebar + page layout shared by the subscriber app and the event-link
// page. Each caller supplies its own nav items and account/guest card.

export const NavIcons = {
  library: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  ),
  downloads: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 4v11" />
      <path d="m7 11 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  ),
  home: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10h14V10" />
    </svg>
  ),
};

export default function LibraryShell({ nav, card, children }: { nav: ReactNode; card?: ReactNode; children: ReactNode }) {
  return (
    <div className="spk-app">
      <style>{SHELL_CSS}</style>
      <aside className="spk-side">
        <AppShellToggle />
        <div className="spk-brand">
          <span className="spk-logo" aria-hidden>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V6l11-2v12" />
              <circle cx="6.5" cy="18" r="2.5" />
              <circle cx="17.5" cy="16" r="2.5" />
            </svg>
          </span>
          <span className="spk-brandname">
            Satya Pyla
            <small>Karaoke</small>
          </span>
        </div>
        <nav className="spk-nav">{nav}</nav>
        {card}
      </aside>
      <main className="spk-main">{children}</main>
    </div>
  );
}

const SHELL_CSS = `
@import url("https://fonts.googleapis.com/css2?family=Nunito:wght@400..800&display=swap");
:root{ color-scheme:light dark; }
body{ background:#1C2128; }
.spk-app{
  --spk-font:"Nunito","Noto Sans Telugu","Segoe UI",system-ui,sans-serif;
  --bg:#1C2128; --surface:#252B34; --surface2:#2E3540; --ink:#EEF0F3; --muted:#A3ABB6; --line:#3A424E;
  --accent:#86B0B8; --accent-ink:#0F1418; --accent-warm:#DDB062; --accent-warm-ink:#15171A;
  --brand-gradient:linear-gradient(120deg,#86B0B8,#DDB062);
  --glow:#2A4047;
  display:flex; min-height:100vh; background:radial-gradient(1100px 460px at 70% -12%, var(--glow) 0%, transparent 62%), var(--bg); color:var(--ink);
}
@media (prefers-color-scheme: light){
  body{ background:#F6F5F2; }
  .spk-app{
    --bg:#F6F5F2; --surface:#FFFFFF; --surface2:#EEEDE9; --ink:#1B1D1F; --muted:#626A73; --line:#E2E0DB;
    --accent:#3D6E77; --accent-ink:#FFFFFF; --accent-warm:#A97722; --accent-warm-ink:#FFFFFF;
    --brand-gradient:linear-gradient(120deg,#3D6E77,#B8862F);
    --glow:#E3ECEE;
  }
}
.spk-side{ flex:none; width:248px; height:100vh; position:sticky; top:0; display:flex; flex-direction:column; gap:28px; padding:26px 18px; border-right:1px solid var(--line); background:color-mix(in srgb, var(--bg) 70%, transparent); transition:width .2s ease, padding .2s ease; }
.spk-collapse{ position:absolute; top:34px; right:-14px; width:28px; height:28px; border-radius:50%; border:1px solid var(--line); background:var(--surface); color:var(--muted); cursor:pointer; display:flex; align-items:center; justify-content:center; z-index:3; transition:all .15s; }
.spk-collapse:hover{ color:var(--ink); border-color:var(--accent); }
.spk-collapse svg{ transition:transform .2s; }
.spk-app[data-collapsed="1"] .spk-collapse svg{ transform:rotate(180deg); }
.spk-app[data-collapsed="1"] .spk-side{ width:76px; padding:26px 12px; }
.spk-app[data-collapsed="1"] .spk-brandname, .spk-app[data-collapsed="1"] .spk-lbl, .spk-app[data-collapsed="1"] .spk-acct{ display:none; }
.spk-app[data-collapsed="1"] .spk-brand{ justify-content:center; padding:0; }
.spk-app[data-collapsed="1"] .spk-navitem{ justify-content:center; padding:12px 0; }
.spk-brand{ display:flex; align-items:center; gap:12px; padding:0 8px; }
.spk-logo{ width:38px; height:38px; flex:none; border-radius:12px; display:flex; align-items:center; justify-content:center; background:var(--brand-gradient); color:var(--accent-ink); }
.spk-brandname{ font:600 1.02rem/1.1 var(--spk-font); white-space:nowrap; }
.spk-brandname small{ display:block; font:700 .64rem var(--spk-font); letter-spacing:.2em; text-transform:uppercase; color:var(--accent-warm); margin-top:3px; }
.spk-nav{ display:flex; flex-direction:column; gap:4px; }
.spk-navitem{ display:flex; align-items:center; gap:12px; width:100%; padding:11px 14px; border:0; border-radius:12px; background:transparent; color:var(--muted);
  font:600 .92rem var(--spk-font); text-align:left; cursor:pointer; text-decoration:none; transition:all .15s; }
.spk-navitem:hover{ background:var(--surface); color:var(--ink); }
.spk-navitem.on{ background:var(--surface2); color:var(--ink); cursor:default; }
.spk-acct{ margin-top:auto; padding:16px; border-radius:16px; background:var(--surface); border:1px solid var(--line); }
.spk-acct p{ margin:0; }
.spk-acct-hi{ font:600 .68rem var(--spk-font); letter-spacing:.14em; text-transform:uppercase; color:var(--muted); }
.spk-acct-name{ margin-top:6px !important; font:700 .92rem var(--spk-font); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.spk-acct-bar{ height:5px; border-radius:5px; background:var(--line); margin:14px 0 10px; overflow:hidden; }
.spk-acct-bar span{ display:block; height:100%; border-radius:5px; background:var(--brand-gradient); }
.spk-acct-left{ font:500 .76rem/1.4 var(--spk-font); color:var(--muted); }
.spk-acct-left b{ color:var(--ink); }
.spk-main{ flex:1; min-width:0; padding:40px clamp(20px,4vw,56px) 96px; max-width:1100px; }
.spk-loading .sk{ border-radius:10px; background:linear-gradient(90deg,var(--surface),var(--surface2),var(--surface)); background-size:200% 100%; animation:spk-sk 1.3s ease infinite; }
@keyframes spk-sk{ to{ background-position:-200% 0; } }
@media (max-width:900px){
  .spk-app{ flex-direction:column; }
  .spk-side, .spk-app[data-collapsed="1"] .spk-side{ position:static; width:auto; height:auto; flex-direction:row; align-items:center; gap:12px; padding:12px 16px; border-right:0; border-bottom:1px solid var(--line); }
  .spk-collapse{ display:none; }
  .spk-nav{ flex-direction:row; margin-left:auto; }
  .spk-navitem, .spk-app[data-collapsed="1"] .spk-navitem{ padding:8px 12px; width:auto; justify-content:flex-start; }
  .spk-app[data-collapsed="1"] .spk-lbl{ display:inline; }
  .spk-acct, .spk-brandname small{ display:none; }
  .spk-main{ padding-top:24px; }
}
@media (prefers-reduced-motion: reduce){ .spk-side, .spk-collapse svg{ transition:none; } }
`;
