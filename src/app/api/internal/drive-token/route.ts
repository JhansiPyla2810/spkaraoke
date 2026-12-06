import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getAppDriveToken } from "@/lib/appDriveToken";

// Server-to-server only: the video Worker asks for a short-lived Drive
// access token here (and caches it), so Google's refresh token never leaves
// this site and reconnecting Google needs no change on Cloudflare.
export async function GET(request: NextRequest) {
  const expected = process.env.WORKER_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const ok =
    !!expected && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ accessToken: await getAppDriveToken(), validForSec: 45 * 60 }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "drive_unavailable" }, { status: 502 });
  }
}
