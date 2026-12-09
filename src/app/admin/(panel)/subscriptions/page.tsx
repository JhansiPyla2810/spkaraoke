import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscribers, subscriptions } from "@/lib/schema";
import { getSubscriptionStatus, PLAN_DURATION_DAYS } from "@/lib/subscriptions";
import {
  createSubscriber,
  deleteSubscriber,
  createSubscription,
  suspendSubscription,
  reactivateSubscription,
  revokeSubscription,
} from "./actions";
import PlanSelect from "../PlanSelect";
import ConfirmSubmit from "../ConfirmSubmit";
import SubmitButton from "@/app/components/SubmitButton";
import LocalTime from "@/app/components/LocalTime";

export default async function SubscriptionsPage() {
  if (!(await isAuthed())) redirect("/admin");

  const allSubscribers = await db.select().from(subscribers).orderBy(desc(subscribers.id));
  const rows = await Promise.all(
    allSubscribers.map(async (s) => {
      const status = await getSubscriptionStatus(s.id);
      const [latestSub] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.subscriberId, s.id))
        .orderBy(desc(subscriptions.id));
      return { subscriber: s, status, latestSub };
    })
  );

  return (
    <div className="adm-page">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 28,
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <h1>
          Subscribers ({allSubscribers.length})
        </h1>
      </div>

      <form
        action={createSubscriber}
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 32,
          padding: 18,
          borderRadius: 12,
          background: "var(--surface)",
          border: "1px solid var(--line)",
        }}
      >
        <input
          name="email"
          type="email"
          placeholder="client@gmail.com"
          required
          style={{
            flex: "1 1 220px",
            padding: "10px 12px",
            borderRadius: 8,
            border: "1px solid var(--line)",
            background: "var(--bg)",
            color: "var(--ink)",
          }}
        />
        <input
          name="name"
          type="text"
          placeholder="Name (optional)"
          style={{
            flex: "1 1 160px",
            padding: "10px 12px",
            borderRadius: 8,
            border: "1px solid var(--line)",
            background: "var(--bg)",
            color: "var(--ink)",
          }}
        />
        <SubmitButton className="btn btn-primary" pendingLabel="Adding...">
          Add subscriber
        </SubmitButton>
      </form>

      <div className="songtable-wrap">
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Name</th>
              <th>Status</th>
              <th>Expires</th>
              <th>Plan</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="emptystate">No subscribers yet.</div>
                </td>
              </tr>
            ) : (
              rows.map(({ subscriber, status, latestSub }) => (
                <tr key={subscriber.id}>
                  <td style={{ fontSize: ".85rem" }}>{subscriber.email}</td>
                  <td style={{ fontSize: ".85rem", color: "var(--muted)" }}>{subscriber.name}</td>
                  <td
                    style={{
                      fontSize: ".82rem",
                      fontWeight: 700,
                      color: status.active ? "var(--good)" : "var(--muted)",
                    }}
                  >
                    {status.active ? "Active" : status.reason === "none" ? "No subscription" : status.reason}
                  </td>
                  <td style={{ fontSize: ".82rem", color: "var(--muted)" }}>
                    {latestSub ? <LocalTime ms={latestSub.expiresAt} /> : "—"}
                  </td>
                  <td style={{ fontSize: ".82rem", color: "var(--muted)" }}>
                    {latestSub?.plan ?? "—"}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      <form action={createSubscription}>
                        <input type="hidden" name="subscriberId" value={subscriber.id} />
                        <PlanSelect name="plan" options={Object.keys(PLAN_DURATION_DAYS)} />
                        <ConfirmSubmit
                          title={latestSub ? `Renew ${subscriber.email}?` : `Activate ${subscriber.email}?`}
                          message={
                            latestSub
                              ? "This adds a {plan} period. It starts after their current period ends, so no days are lost, and the subscriber gets access straight away."
                              : "This starts a {plan} subscription from today. The subscriber gets access straight away."
                          }
                          confirmLabel={latestSub ? "Renew" : "Activate"}
                        >
                          {latestSub ? "Renew" : "Activate"}
                        </ConfirmSubmit>
                      </form>

                      {latestSub && !latestSub.revoked && (
                        <>
                          {latestSub.suspended ? (
                            <form action={reactivateSubscription}>
                              <input type="hidden" name="id" value={latestSub.id} />
                              <ConfirmSubmit
                                title={`Reactivate ${subscriber.email}?`}
                                message="Access is restored right away, and the subscriber's app picks it up within seconds."
                                confirmLabel="Reactivate"
                              >
                                Reactivate
                              </ConfirmSubmit>
                            </form>
                          ) : (
                            <form action={suspendSubscription}>
                              <input type="hidden" name="id" value={latestSub.id} />
                              <ConfirmSubmit
                                title={`Suspend ${subscriber.email}?`}
                                message="Their access is paused right away: songs stop playing and downloaded songs can't be played until you reactivate. Nothing is deleted, and you can undo this."
                                confirmLabel="Suspend"
                              >
                                Suspend
                              </ConfirmSubmit>
                            </form>
                          )}
                          <form action={revokeSubscription}>
                            <input type="hidden" name="id" value={latestSub.id} />
                            <ConfirmSubmit
                              title={`Revoke ${subscriber.email}?`}
                              message="This ends their current subscription for good, with no refund of days. Access stops right away. To give them access again you'd have to add a new subscription."
                              confirmLabel="Revoke"
                              danger
                              style={{ color: "#B02A37" }}
                            >
                              Revoke
                            </ConfirmSubmit>
                          </form>
                        </>
                      )}

                      <form action={deleteSubscriber}>
                        <input type="hidden" name="id" value={subscriber.id} />
                        <ConfirmSubmit
                          title={`Delete ${subscriber.email}?`}
                          message="This permanently removes the subscriber, all their subscriptions and their sign-in. It can't be undone."
                          confirmLabel="Delete"
                          danger
                          style={{ color: "#B02A37" }}
                        >
                          Delete
                        </ConfirmSubmit>
                      </form>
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
