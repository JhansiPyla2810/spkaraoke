import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { events } from "@/lib/schema";
import { getAppDriveToken } from "@/lib/appDriveToken";
import { requireStreamProof } from "@/lib/streamProof";
import { checkAppSession, getSessionSubscriberId } from "@/lib/appAuth";
import { fileInCatalog } from "@/lib/appCatalogCheck";
import { signVideoTicket } from "@/lib/videoTicket";
import { streamBindingEnabled } from "@/lib/streamProof";
import { streamProofKey } from "@/lib/offlineKeys";
import { appSessions } from "@/lib/schema";

const ALL_SONGS_EVENT_NAME = "All Songs";

// Hands the app a short-lived ticket to stream one video from the video
// Worker. This is where the subscription is checked; the Worker only
// verifies the signature.
export async function GET(request: NextRequest, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;
  const auth = request.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return NextResponse.json({ error: "missing_token" }, { status: 401 });

  const session = await checkAppSession(token);
  if (!session.ok) return NextResponse.json({ error: session.reason }, { status: 401 });
  const noProof = await requireStreamProof(request, token);
  if (noProof) return noProof;
  const subscriberId = await getSessionSubscriberId(token);
  if (!subscriberId) return NextResponse.json({ error: "invalid_session" }, { status: 401 });

  const workerUrl = process.env.VIDEO_WORKER_URL;
  if (!workerUrl || !process.env.WORKER_SECRET) return NextResponse.json({ error: "worker_not_configured" }, { status: 503 });

  const [event] = await db.select().from(events).where(eq(events.name, ALL_SONGS_EVENT_NAME));
  if (!event) return NextResponse.json({ error: "catalog_not_found" }, { status: 404 });

  let accessToken: string;
  try {
    accessToken = await getAppDriveToken();
  } catch {
    return NextResponse.json({ error: "drive_unavailable" }, { status: 502 });
  }
  if (!(await fileInCatalog(fileId, event.driveFolderId, accessToken))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // A player that hit an error asks for ?alt=1: hand it the second video
  // server (another Cloudflare account) if one is configured.
  const second = process.env.VIDEO_WORKER_URL_2;
  const base = request.nextUrl.searchParams.get("alt") === "1" && second ? second : workerUrl;
  // With device binding on, the ticket also carries a sealed proof key.
  let proofKey: Buffer | undefined;
  if (streamBindingEnabled()) {
    const [row] = await db.select().from(appSessions).where(eq(appSessions.sessionToken, token));
    if (row) proofKey = streamProofKey(token, row.deviceId);
  }
  const { ticket, expiresAt } = signVideoTicket(fileId, subscriberId, undefined, proofKey);
  return NextResponse.json({
    url: `${base.replace(/\/$/, "")}/v/${encodeURIComponent(fileId)}?t=${encodeURIComponent(ticket)}`,
    expiresAt,
  });
}
