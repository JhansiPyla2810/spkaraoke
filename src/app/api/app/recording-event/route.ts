import { NextRequest, NextResponse } from "next/server";
import { checkAppSession } from "@/lib/appAuth";
import { db } from "@/lib/db";
import { appSessions, recordingEvents } from "@/lib/schema";
import { ensureRecordingTable } from "@/lib/recordingTable";
import { eq } from "drizzle-orm";

// The desktop app reports when it notices a recorder running. Warn-only on
// the user's side; this just keeps a record for the admin.
export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return NextResponse.json({ ok: false }, { status: 401 });
  const session = await checkAppSession(token);
  if (!session.ok) return NextResponse.json({ ok: false }, { status: 401 });

  let names: unknown;
  try {
    ({ names } = await request.json());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!Array.isArray(names) || names.length === 0) return NextResponse.json({ ok: false }, { status: 400 });
  const detected = names.map((n) => String(n).slice(0, 60)).slice(0, 10).join(", ");

  await ensureRecordingTable();
  const [row] = await db.select().from(appSessions).where(eq(appSessions.sessionToken, token));
  await db.insert(recordingEvents).values({
    subscriberId: session.subscriberId,
    deviceId: row?.deviceId ?? "",
    detected,
    detectedAt: Date.now(),
  });
  return NextResponse.json({ ok: true });
}
