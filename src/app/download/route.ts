// Sends the visitor straight to the newest Windows installer. The file name
// carries the version, so look it up from the public releases repo instead of
// hard-coding it; fall back to the releases page if anything goes wrong.
const REPO = "JhansiPyla2810/spkaraoke-releases";
const FALLBACK = `https://github.com/${REPO}/releases/latest`;


// The app only exists for Windows. Someone on a Mac, phone or tablet gets a
// short explanation instead of an installer they can't run. (?force=1 skips
// this, e.g. to download the installer on one computer for another.)
function notWindowsPage(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Windows only — Satya Pyla Karaoke</title>
<style>body{font-family:system-ui,sans-serif;background:#0d0b14;color:#f3f1f8;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}main{max-width:460px;text-align:center}h1{font-size:1.4rem}p{color:#b9b4c8;line-height:1.5}a{display:inline-block;margin:8px 6px 0;padding:10px 18px;border-radius:999px;background:#7c3aed;color:#fff;text-decoration:none;font-weight:700}a.g{background:transparent;border:1px solid #4a4560;color:#d8d3e6}</style></head>
<body><main><h1>The app is for Windows computers</h1><p>Satya Pyla Karaoke runs on Windows PCs. Open this page on your Windows computer to download it.</p>
<p lang="te">Satya Pyla Karaoke యాప్ Windows కంప్యూటర్లలో మాత్రమే పనిచేస్తుంది. డౌన్‌లోడ్ చేయడానికి ఈ పేజీని మీ Windows కంప్యూటర్‌లో తెరవండి.</p>
<a href="/">Back to the site</a><a class="g" href="/download?force=1">Download anyway</a></main></body></html>`;
  return new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET(request: Request) {
  const ua = request.headers.get("user-agent") || "";
  const forced = new URL(request.url).searchParams.get("force") === "1";
  if (!forced && /Macintosh|Mac OS X|iPhone|iPad|iPod|Android|CrOS|Linux/i.test(ua) && !/Windows/i.test(ua)) {
    return notWindowsPage();
  }
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
    });
    if (res.ok) {
      const rel = (await res.json()) as { assets?: { name: string; browser_download_url: string }[] };
      const exe = rel.assets?.find((a) => a.name.toLowerCase().endsWith(".exe"));
      if (exe) return Response.redirect(exe.browser_download_url, 302);
    }
  } catch {}
  return Response.redirect(FALLBACK, 302);
}
