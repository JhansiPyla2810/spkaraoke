import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSessions } from "@/lib/schema";
import { streamProofKey } from "@/lib/offlineKeys";

// Device binding for video requests. A stolen login token alone can't stream:
// the app also signs each request with a key only the registered device can
// unwrap (its private key lives in Windows-protected storage).
//
// Off by default so older app versions keep working. Set STREAM_BIND=1 once
// every user has updated the app.
const MAX_SKEW_MS = 10 * 60 * 1000;

export function streamBindingEnabled(): boolean {
  return process.env.STREAM_BIND === "1";
}

export function signStreamRequest(key: Buffer, ts: string, pathname: string): string {
  return crypto.createHmac("sha256", key).update(`${ts}|${pathname}`).digest("hex");
}

// Returns a denial response, or null when the request may proceed.
export async function requireStreamProof(request: NextRequest, sessionToken: string): Promise<NextResponse | null> {
  if (!streamBindingEnabled()) return null;
  const deny = () => NextResponse.json({ error: "device_proof_required" }, { status: 403 });

  const ts = request.headers.get("x-spk-ts") || "";
  const sig = request.headers.get("x-spk-sig") || "";
  const tsNum = Number(ts);
  if (!sig || !Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > MAX_SKEW_MS) return deny();

  const [row] = await db.select().from(appSessions).where(eq(appSessions.sessionToken, sessionToken));
  if (!row) return deny();

  const expected = signStreamRequest(streamProofKey(sessionToken, row.deviceId), ts, request.nextUrl.pathname);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return deny();
  return null;
}
