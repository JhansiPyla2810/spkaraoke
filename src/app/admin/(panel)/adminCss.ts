// Look of the admin panel, applied on top of the shared sidebar shell so
// every page has the same width, heading, table, form and button style.
export const ADMIN_CSS = `
.spk-main{ max-width:1280px; }
.adm-page{ width:100%; font-family:var(--spk-font); color:var(--ink); }
.adm-page h1{ margin:0 0 24px; font:800 clamp(1.6rem,3vw,2.1rem)/1.1 var(--spk-font); letter-spacing:-.02em; }
.adm-page h2{ margin:28px 0 12px; font:700 1.1rem var(--spk-font); }
.adm-page p{ line-height:1.55; }
.adm-page a{ color:var(--accent); }

/* tables: always the full page width, same rhythm everywhere */
.adm-page .songtable-wrap{ width:100%; overflow:visible; background:var(--surface); border:1px solid var(--line); border-radius:16px; box-shadow:none; }
.adm-page table{ width:100%; min-width:0; border-collapse:collapse; }
.adm-page thead th{ padding:14px 16px; text-align:left; font:700 .72rem var(--spk-font); letter-spacing:.1em; text-transform:uppercase; color:var(--muted); background:var(--surface2); border-bottom:1px solid var(--line); white-space:nowrap; }
.adm-page thead th:first-child{ border-top-left-radius:15px; }
.adm-page thead th:last-child{ border-top-right-radius:15px; }
.adm-page tbody td{ padding:14px 16px; border-bottom:1px solid var(--line); vertical-align:middle; }
.adm-page tbody tr:last-child td{ border-bottom:0; }
.adm-page tbody tr:hover{ background:color-mix(in srgb, var(--surface2) 55%, transparent); }
.adm-page .emptystate{ padding:44px 20px; text-align:center; color:var(--muted); }

/* buttons + inputs */
.adm-page .btn{ border-radius:999px; font-family:var(--spk-font); font-weight:700; }
.adm-page .btn-primary{ background:var(--brand-gradient); color:var(--accent-ink); border:0; }
.adm-page .btn-ghost{ background:transparent; color:var(--ink); border:1px solid var(--line); }
.adm-page .btn-ghost:hover{ border-color:var(--accent); }
.adm-page input:not([type=checkbox]):not([type=range]), .adm-page select, .adm-page textarea{
  border:1px solid var(--line); background:var(--bg); color:var(--ink); border-radius:12px; padding:10px 13px; font:500 .9rem var(--spk-font); }
.adm-page input:focus, .adm-page select:focus, .adm-page textarea:focus{ outline:2px solid var(--accent); outline-offset:1px; }
.adm-page .form-row label{ color:var(--muted); font-weight:700; font-size:.8rem; }

.adm-page td form{ display:inline-flex; align-items:center; gap:8px; }
.adm-page td .btn{ font-size:.78rem; padding:8px 14px; }
.adm-page select, .adm-page .adm-select{ border-radius:999px; padding:6px 30px 6px 14px; font-size:.78rem; font-weight:700; cursor:pointer; }
.adm-dialog{ border:1px solid var(--line); background:var(--surface); color:var(--ink); border-radius:20px; padding:26px 28px; width:min(440px,92vw); font-family:var(--spk-font); box-shadow:0 30px 80px -20px rgba(0,0,0,.6); }
.adm-dialog::backdrop{ background:rgba(8,10,14,.6); backdrop-filter:blur(4px); }
.adm-dialog h3{ margin:0 0 10px; font:800 1.2rem var(--spk-font); }
.adm-dialog p{ margin:0 0 22px; color:var(--muted); line-height:1.55; }
.adm-dialog-actions{ display:flex; justify-content:flex-end; gap:10px; }
.adm-dialog .btn{ border-radius:999px; font:700 .85rem var(--spk-font); padding:10px 20px; cursor:pointer; }
.adm-dialog .btn-primary{ background:var(--brand-gradient); color:var(--accent-ink); border:0; }
.adm-dialog .btn-ghost{ background:transparent; color:var(--ink); border:1px solid var(--line); }
.adm-dialog .adm-danger{ background:#B02A37; color:#fff; border:0; }
.adm-dd{ position:relative; }
.adm-dd-btn{ display:inline-flex; align-items:center; justify-content:space-between; gap:10px; min-width:112px; padding:8px 12px 8px 16px; border-radius:999px; border:1px solid var(--line);
  background:var(--surface2); color:var(--ink); font:700 .78rem var(--spk-font); cursor:pointer; text-transform:capitalize; }
.adm-dd-btn:hover, .adm-dd-btn[aria-expanded="true"]{ border-color:var(--accent); }
.adm-dd-btn svg{ flex:none; color:var(--muted); }
.adm-dd-menu{ position:absolute; z-index:30; top:calc(100% + 6px); left:0; min-width:100%; margin:0; padding:6px; list-style:none; border-radius:14px;
  background:var(--surface); border:1px solid var(--line); box-shadow:0 18px 40px -12px rgba(0,0,0,.45); }
.adm-dd-menu button{ display:block; width:100%; text-align:left; padding:9px 12px; border:0; border-radius:10px; background:transparent; color:var(--ink);
  font:600 .82rem var(--spk-font); text-transform:capitalize; cursor:pointer; }
.adm-dd-menu button:hover{ background:var(--surface2); }
.adm-dd-menu button.on{ background:var(--surface2); color:var(--accent); }
.adm-logout{ width:100%; padding:9px 12px; border-radius:999px; border:1px solid var(--line); background:transparent; color:var(--ink); font:700 .8rem var(--spk-font); cursor:pointer; }
.adm-logout:hover{ border-color:var(--accent); }
`;
