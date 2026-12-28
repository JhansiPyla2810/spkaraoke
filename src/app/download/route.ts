// Sends the visitor straight to the newest Windows installer. The file name
// carries the version, so look it up from the public releases repo instead of
// hard-coding it; fall back to the releases page if anything goes wrong.
const REPO = "JhansiPyla2810/spkaraoke-releases";
const FALLBACK = `https://github.com/${REPO}/releases/latest`;

export const revalidate = 300;

export async function GET() {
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
