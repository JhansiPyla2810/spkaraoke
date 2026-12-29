import { NextRequest, NextResponse } from "next/server";
import { checkAppSession } from "@/lib/appAuth";
import { db } from "@/lib/db";
import { appSessions, recordingEvents, subscribers } from "@/lib/schema";
import { sendAlertEmail } from "@/lib/alertEmail";
import { ensureRecordingTable } from "@/lib/recordingTable";
import { and, eq, gt } from "drizzle-orm";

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
  // Email the admins, but at most once per 10 minutes per customer so a
  // repeat detection doesn't flood the inbox (every event is still saved).
  const recent = await db
    .select({ id: recordingEvents.id })
    .from(recordingEvents)
    .where(and(eq(recordingEvents.subscriberId, session.subscriberId), gt(recordingEvents.detectedAt, Date.now() - 10 * 60 * 1000)))
    .limit(1);
  const [subscriber] = await db.select().from(subscribers).where(eq(subscribers.id, session.subscriberId));

  await db.insert(recordingEvents).values({
    subscriberId: session.subscriberId,
    deviceId: row?.deviceId ?? "",
    detected,
    detectedAt: Date.now(),
  });
  if (recent.length === 0) {
    try {
      await sendAlertEmail(
        `Recording detected: ${subscriber?.name || subscriber?.email || `subscriber ${session.subscriberId}`}`,
        [
          "The Satya Pyla Karaoke app detected recording software on a customer's PC.",
          "",
          `Customer: ${subscriber?.name || "(no name)"} <${subscriber?.email ?? "unknown"}>`,
          `Detected: ${detected}`,
          `Device: ${row?.deviceId ?? "unknown"}`,
          `Time: ${new Date().toUTCString()}`,
          "",
          "The customer saw a warning; playback was not blocked. Every detection is also listed in the admin panel.",
        ].join("\n")
      );
    } catch (e) {
      console.error("[recording-event] email failed:", e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ ok: true });
}
