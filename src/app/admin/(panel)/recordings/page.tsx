import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { recordingEvents, subscribers } from "@/lib/schema";
import { ensureRecordingTable } from "@/lib/recordingTable";
import LocalTime from "@/app/components/LocalTime";

export default async function RecordingsPage() {
  if (!(await isAuthed())) redirect("/admin");
  await ensureRecordingTable();
  const [events, subs] = await Promise.all([
    db.select().from(recordingEvents).orderBy(desc(recordingEvents.detectedAt)).limit(200),
    db.select().from(subscribers),
  ]);
  const email = new Map(subs.map((s) => [s.id, s.email]));

  return (
    <div className="adm-page">
      <h1>Recording alerts</h1>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginBottom: 18 }}>
        Each row is a time the app noticed a screen/audio recorder running. The subscriber was warned; playback
        was not blocked. Newest 200 shown. Repeated rows for one person are a good reason to follow up.
      </p>
      <div className="songtable-wrap">
        <table>
          <thead>
            <tr><th>When</th><th>Subscriber</th><th>Detected</th><th>Device</th></tr>
          </thead>
          <tbody>
            {events.length === 0 ? (
              <tr><td colSpan={4}><div className="emptystate">Nothing detected so far.</div></td></tr>
            ) : (
              events.map((e) => (
                <tr key={e.id}>
                  <td style={{ fontSize: ".8rem", color: "var(--muted)" }}><LocalTime ms={e.detectedAt} /></td>
                  <td style={{ fontSize: ".85rem" }}>{email.get(e.subscriberId) ?? "(deleted)"}</td>
                  <td style={{ fontSize: ".85rem", fontWeight: 700 }}>{e.detected}</td>
                  <td style={{ fontSize: ".75rem", color: "var(--muted)", fontFamily: "monospace" }}>{e.deviceId.slice(0, 8)}…</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
