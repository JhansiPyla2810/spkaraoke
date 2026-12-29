import { redirect } from "next/navigation";
import { desc, sql } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { devices, subscribers } from "@/lib/schema";
import { ensureOverlapTable } from "@/lib/overlapTable";
import ConfirmSubmit from "../ConfirmSubmit";
import LocalTime from "@/app/components/LocalTime";
import { deactivateDevice, signOutSubscriber } from "../devices/actions";

type Overlap = {
  id: number;
  subscriber_id: number;
  device_id: string;
  other_device_id: string;
  play_count: number;
  first_play_at: number;
  last_play_at: number;
  reported_at: number;
  kind: string;
};

export default async function OverlapsPage() {
  if (!(await isAuthed())) redirect("/admin");
  await ensureOverlapTable();
  const res = await db.run(sql.raw("SELECT * FROM offline_overlaps ORDER BY reported_at DESC LIMIT 200"));
  const rows = res.rows as unknown as Overlap[];
  const [subs, devs] = await Promise.all([db.select().from(subscribers), db.select().from(devices).orderBy(desc(devices.id))]);
  const email = new Map(subs.map((s) => [s.id, s.email]));
  const devByDeviceId = new Map(devs.map((d) => [d.deviceId, d]));

  return (
    <div className="adm-page">
      <h1>Shared use</h1>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginBottom: 18 }}>
        A row appears when a device reports playing downloaded songs offline <b>after</b> a different device
        had signed in to the same subscription — i.e. the subscription was used on two devices at once.
        Detected when the offline device next connects. You get an email too. &ldquo;Sign out&rdquo; ends the
        customer&rsquo;s current app session; &ldquo;Deactivate&rdquo; also stops the offline device&rsquo;s downloads from
        playing or renewing. Newest 200 shown.
      </p>
      <div className="songtable-wrap">
        <table>
          <thead>
            <tr><th>Reported</th><th>Subscriber</th><th>Device</th><th>Songs</th><th>Played between</th><th></th></tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={6}><div className="emptystate">Nothing detected so far.</div></td></tr>
            ) : (
              rows.map((o) => {
                const dev = devByDeviceId.get(o.device_id);
                const who = email.get(o.subscriber_id) ?? "(deleted)";
                return (
                  <tr key={o.id}>
                    <td style={{ fontSize: ".8rem", color: "var(--muted)" }}><LocalTime ms={o.reported_at} /></td>
                    <td style={{ fontSize: ".85rem" }}>{who}</td>
                    <td style={{ fontSize: ".75rem", color: "var(--muted)", fontFamily: "monospace" }}>{o.device_id.slice(0, 8)}…</td>
                    {o.kind === "tamper" ? (
                      <td colSpan={2} style={{ fontSize: ".85rem", fontWeight: 700, color: "#B02A37" }}>
                        Play log deleted or edited on this device
                      </td>
                    ) : (
                      <>
                        <td style={{ fontSize: ".85rem", fontWeight: 700 }}>{o.play_count}</td>
                        <td style={{ fontSize: ".78rem", color: "var(--muted)" }}>
                          <LocalTime ms={o.first_play_at} /> – <LocalTime ms={o.last_play_at} />
                        </td>
                      </>
                    )}
                    <td>
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                        <form action={signOutSubscriber}>
                          <input type="hidden" name="subscriberId" value={o.subscriber_id} />
                          <ConfirmSubmit
                            title="Sign this subscriber out?"
                            message={`${who} will be signed out of the app right away and can sign in again.`}
                            confirmLabel="Sign out"
                          >
                            Sign out
                          </ConfirmSubmit>
                        </form>
                        {dev && dev.status === "active" && (
                          <form action={deactivateDevice}>
                            <input type="hidden" name="id" value={dev.id} />
                            <ConfirmSubmit
                              title="Deactivate the offline device?"
                              message="Its downloaded songs stop playing and can't renew once it connects. You can reactivate it later."
                              confirmLabel="Deactivate"
                              danger
                              style={{ color: "#B02A37" }}
                            >
                              Deactivate
                            </ConfirmSubmit>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
