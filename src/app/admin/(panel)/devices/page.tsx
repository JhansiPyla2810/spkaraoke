import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { appSessions, devices, subscribers } from "@/lib/schema";
import ConfirmSubmit from "../ConfirmSubmit";
import LocalTime from "@/app/components/LocalTime";
import { deactivateDevice, reactivateDevice, signOutSubscriber } from "./actions";

export default async function DevicesPage() {
  if (!(await isAuthed())) redirect("/admin");

  const [devs, sessions, subs] = await Promise.all([
    db.select().from(devices).orderBy(desc(devices.lastSeenAt)),
    db.select().from(appSessions),
    db.select().from(subscribers),
  ]);
  const email = new Map(subs.map((s) => [s.id, s.email]));
  const signedIn = new Set(sessions.map((s) => s.deviceId));

  return (
    <div className="adm-page">
      <h1>Devices ({devs.length})</h1>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginBottom: 18 }}>
        A subscription can be signed in on one device at a time. Deactivating a device signs it out and stops
        its downloaded songs from playing or renewing.
      </p>
      <div className="songtable-wrap">
        <table>
          <thead>
            <tr>
              <th>Subscriber</th>
              <th>Device</th>
              <th>Registered</th>
              <th>Last seen</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {devs.length === 0 ? (
              <tr><td colSpan={6}><div className="emptystate">No devices yet.</div></td></tr>
            ) : (
              devs.map((d) => (
                <tr key={d.id}>
                  <td style={{ fontSize: ".85rem" }}>{email.get(d.subscriberId) ?? "(deleted)"}</td>
                  <td style={{ fontSize: ".75rem", color: "var(--muted)", fontFamily: "monospace" }}>{d.deviceId.slice(0, 8)}…</td>
                  <td style={{ fontSize: ".8rem", color: "var(--muted)" }}><LocalTime ms={d.registeredAt} /></td>
                  <td style={{ fontSize: ".8rem", color: "var(--muted)" }}><LocalTime ms={d.lastSeenAt} /></td>
                  <td style={{ fontSize: ".82rem", fontWeight: 700, color: d.status === "active" ? "var(--good)" : "#B02A37" }}>
                    {d.status === "active" ? (signedIn.has(d.deviceId) ? "Signed in now" : "Active") : "Deactivated"}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      {signedIn.has(d.deviceId) && (
                        <form action={signOutSubscriber}>
                          <input type="hidden" name="subscriberId" value={d.subscriberId} />
                          <ConfirmSubmit
                            title="Sign this subscriber out?"
                            message={`${email.get(d.subscriberId) ?? "They"} will be signed out of the app right away and can sign in again.`}
                            confirmLabel="Sign out"
                          >
                            Sign out
                          </ConfirmSubmit>
                        </form>
                      )}
                      {d.status === "active" ? (
                        <form action={deactivateDevice}>
                          <input type="hidden" name="id" value={d.id} />
                          <ConfirmSubmit
                          title="Deactivate this device?"
                          message="It is signed out right away, and songs downloaded on it stop playing and can't renew. Only do this for a lost or shared computer. You can reactivate it later."
                          confirmLabel="Deactivate"
                          danger
                          style={{ color: "#B02A37" }}
                        >
                          Deactivate
                        </ConfirmSubmit>
                        </form>
                      ) : (
                        <form action={reactivateDevice}>
                          <input type="hidden" name="id" value={d.id} />
                          <ConfirmSubmit
                          title="Reactivate this device?"
                          message="The device can sign in, download and play again."
                          confirmLabel="Reactivate"
                        >
                          Reactivate
                        </ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
