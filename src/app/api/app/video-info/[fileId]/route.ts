import { NextRequest, NextResponse } from "next/server";
import { getAppDriveToken } from "@/lib/appDriveToken";
import { requireStreamProof } from "@/lib/streamProof";
import { checkAppSession } from "@/lib/appAuth";

// The player streams video in ranges, and some formats (e.g. WebM) don't
// state their length up front, so the browser reports "unknown duration".
// Drive knows each video's length; the player asks here as a fallback.
const TTL_MS = 60 * 60 * 1000;
const cache = new Map<string, { at: number; durationMs: number | null }>();

export async function GET(request: NextRequest, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const token = request.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ error: "missing_token" }, { status: 401 });
  const session = await checkAppSession(token);
  if (!session.ok) return NextResponse.json({ error: session.reason }, { status: 401 });
  const noProof = await requireStreamProof(request, token);
  if (noProof) return noProof;

  const hit = cache.get(fileId);
  if (hit && Date.now() - hit.at < TTL_MS) return NextResponse.json({ durationMs: hit.durationMs });

  let accessToken: string;
  try {
    accessToken = await getAppDriveToken();
  } catch {
    return NextResponse.json({ error: "drive_unavailable" }, { status: 502 });
  }
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=videoMediaMetadata(durationMillis)&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const data = (await res.json()) as { videoMediaMetadata?: { durationMillis?: string } };
  const ms = Number(data.videoMediaMetadata?.durationMillis);
  const durationMs = Number.isFinite(ms) && ms > 0 ? ms : null;
  if (cache.size > 5000) cache.clear();
  cache.set(fileId, { at: Date.now(), durationMs });
  return NextResponse.json({ durationMs });
}
