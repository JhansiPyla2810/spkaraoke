// Look of the video player, shared by the subscriber app and the event-link
// page. Class names are prefixed "pl-" and only style the player overlay.
export const PLAYER_CSS = `
.pl-backdrop{ position:fixed; inset:0; z-index:1000; display:flex; align-items:center; justify-content:center; padding:0;
  background:rgba(8,10,14,.88); backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px); font-family:var(--spk-font,system-ui,sans-serif); }
.pl-frame{ position:relative; width:100%; max-width:1080px; aspect-ratio:16/9; border-radius:20px; overflow:hidden; background:#000;
  box-shadow:0 40px 90px -30px rgba(0,0,0,.9), 0 0 0 1px rgba(255,255,255,.08); }
.pl-frame.pl-full{ max-width:none; width:100%; height:100%; aspect-ratio:auto; border-radius:0; box-shadow:none; }
.pl-frame.pl-idle{ cursor:none; }
.pl-video{ display:block; width:100%; height:100%; }

.pl-wm{ position:absolute; z-index:2; text-align:left; color:rgba(255,255,255,.95); background:rgba(0,0,0,.5); backdrop-filter:blur(3px);
  padding:clamp(13px,2.2vh,18px) clamp(18px,3vw,24px); border-radius:12px; pointer-events:none; line-height:1.5; max-width:80%; }
.pl-wm .l1{ font-size:clamp(1.3rem,3.4vh,1.7rem); font-weight:700; }
.pl-wm .l3{ font-size:clamp(1.05rem,2.5vh,1.3rem); color:rgba(255,255,255,.85); }
.pl-wm .l4{ font-size:clamp(.95rem,2.1vh,1.15rem); color:rgba(255,255,255,.65); }

.pl-close{ position:absolute; top:14px; right:14px; z-index:3; width:40px; height:40px; border-radius:50%; border:1px solid rgba(255,255,255,.18);
  background:rgba(20,24,30,.55); backdrop-filter:blur(8px); color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center;
  transition:opacity .2s, background .15s; }
.pl-close:hover{ background:rgba(224,103,92,.85); }
.pl-idle .pl-close, .pl-idle .pl-bar{ opacity:0; pointer-events:none; }

.pl-center{ position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); z-index:2; text-align:center; color:#fff; }
.pl-spinner{ width:58px; height:58px; margin:0 auto 12px; border-radius:50%; border:4px solid rgba(255,255,255,.15); border-top-color:var(--accent,#86B0B8); border-right-color:var(--accent-warm,#DDB062); animation:pl-spin .9s linear infinite; }
@keyframes pl-spin{ to{ transform:rotate(360deg); } }
.pl-ring{ width:78px; height:78px; margin:0 auto 12px; border-radius:50%; display:flex; align-items:center; justify-content:center; }
.pl-ring span{ width:62px; height:62px; border-radius:50%; background:rgba(14,18,22,.92); display:flex; align-items:center; justify-content:center; font-size:.85rem; font-weight:700; }
.pl-center p{ margin:0; font-size:.82rem; font-weight:600; color:rgba(255,255,255,.8); letter-spacing:.04em; }
.pl-card{ background:rgba(20,24,30,.7); backdrop-filter:blur(10px); border:1px solid rgba(255,255,255,.12); border-radius:16px; padding:22px 28px; }
.pl-card p{ margin-bottom:14px; font-size:.95rem; }
.pl-retry{ border:0; border-radius:999px; padding:10px 22px; font:700 .85rem var(--spk-font,system-ui); cursor:pointer; background:var(--brand-gradient,linear-gradient(120deg,#86B0B8,#DDB062)); color:var(--accent-ink,#0F1418); }

.pl-bigplay{ position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); z-index:2; width:88px; height:88px; border-radius:50%; cursor:pointer;
  border:1px solid rgba(255,255,255,.25); background:rgba(20,24,30,.5); backdrop-filter:blur(10px); color:#fff; display:flex; align-items:center; justify-content:center;
  padding-left:5px; transition:transform .15s, background .15s; }
.pl-bigplay:hover{ transform:translate(-50%,-50%) scale(1.07); background:var(--brand-gradient,rgba(20,24,30,.7)); color:var(--accent-ink,#fff); border-color:transparent; }

.pl-bar{ position:absolute; left:0; right:0; bottom:0; z-index:3; padding:56px 20px 14px; display:flex; flex-direction:column; gap:2px;
  background:linear-gradient(to top, rgba(0,0,0,.82), rgba(0,0,0,.45) 55%, transparent); transition:opacity .2s; }
.pl-title{ font-size:clamp(.95rem,1.1vw + .5rem,1.2rem); font-weight:700; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-shadow:0 1px 8px rgba(0,0,0,.6); margin-bottom:4px; }

.pl-seek{ position:relative; height:20px; display:flex; align-items:center; cursor:pointer; touch-action:none; }
.pl-track{ position:relative; width:100%; height:5px; border-radius:999px; background:rgba(255,255,255,.28); transition:height .12s; }
.pl-seek:hover .pl-track{ height:8px; }
.pl-fill{ height:100%; border-radius:999px; background:var(--brand-gradient,linear-gradient(120deg,#86B0B8,#DDB062)); }
.pl-thumb{ position:absolute; top:50%; width:14px; height:14px; margin:-7px 0 0 -7px; border-radius:50%; background:#fff; box-shadow:0 2px 8px rgba(0,0,0,.5); transform:scale(0); transition:transform .12s; pointer-events:none; }
.pl-seek:hover .pl-thumb{ transform:scale(1); }
.pl-hover{ position:absolute; bottom:calc(100% + 8px); transform:translateX(-50%); background:rgba(20,24,30,.92); color:#fff; font-size:.74rem; font-weight:700;
  padding:4px 9px; border-radius:8px; pointer-events:none; white-space:nowrap; }

.pl-row{ display:flex; align-items:center; gap:6px; margin-top:2px; }
.pl-btn{ flex:none; width:40px; height:40px; border-radius:50%; border:0; background:transparent; color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:background .15s; }
.pl-btn:hover:not(:disabled){ background:rgba(255,255,255,.16); }
.pl-btn:disabled{ opacity:.4; cursor:default; }
.pl-vol{ width:70px; flex:none; accent-color:var(--accent-warm,#DDB062); }
.pl-time{ margin-left:8px; font-size:.8rem; font-weight:700; color:#fff; font-variant-numeric:tabular-nums; white-space:nowrap; }
.pl-time i{ font-style:normal; color:rgba(255,255,255,.55); margin:0 4px; }
.pl-spacer{ flex:1; }
.pl-speed{ flex:none; height:32px; padding:0 13px; border-radius:999px; border:1px solid rgba(255,255,255,.3); background:transparent; color:#fff; font:700 .76rem var(--spk-font,system-ui); cursor:pointer; transition:all .15s; }
.pl-speed:hover{ background:rgba(255,255,255,.16); }
/* Phones and short landscape screens: much smaller watermark, pinned to the top-left corner of the screen. */
@media (max-width:900px), (max-height:520px){
  .pl-wm{ top:6px !important; left:6px !important; padding:6px 10px; border-radius:8px; line-height:1.4; max-width:72%; backdrop-filter:none; background:rgba(0,0,0,.45); }
  .pl-wm .l1{ font-size:.82rem; font-weight:600; }
  .pl-wm .l3{ font-size:.7rem; }
  .pl-wm .l4{ font-size:.65rem; }
}
@media (max-width:640px){ .pl-vol{ display:none; } .pl-bar{ padding:40px 12px 10px; } }
@media (prefers-reduced-motion: reduce){ .pl-spinner{ animation-duration:2s; } }
`;
