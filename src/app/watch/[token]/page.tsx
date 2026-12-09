import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { accessGrants, events } from "@/lib/schema";
import { cleanupGrantDriveAccess } from "@/lib/grantCleanup";
import VideoSection from "./VideoSection";
import AutoExpireWatcher from "./AutoExpireWatcher";
import SessionGate from "./SessionGate";
import LocalTime from "@/app/components/LocalTime";
import LibraryShell, { NavIcons } from "@/components/LibraryShell";

export const dynamic = "force-dynamic";

function ExpiredNotice({
  title,
  body = "If you think this is a mistake, contact us and we'll send a fresh link.",
  startsAt,
}: {
  title: string;
  body?: string;
  startsAt?: number;
}) {
  return (
    <div style={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div
        style={{
          maxWidth: 460,
          width: "100%",
          textAlign: "center",
          padding: "36px 28px",
          borderRadius: 20,
          background: "var(--surface)",
          border: "1px solid var(--line)",
        }}
      >
        <p style={{ fontSize: ".75rem", fontWeight: 700, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--muted)", marginBottom: 10 }}>
          Satya Pyla Karaoke
        </p>
        <h1 style={{ fontFamily: "Archivo, sans-serif", fontSize: "1.4rem", marginBottom: 12 }}>{title}</h1>
        {startsAt ? (
          <p style={{ fontWeight: 700, marginBottom: 12 }}>
            Opens <LocalTime ms={startsAt} />
          </p>
        ) : null}
        <p style={{ color: "var(--muted)", lineHeight: 1.6 }}>{body}</p>
      </div>
    </div>
  );
}

export default async function WatchPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const [grant] = await db.select().from(accessGrants).where(eq(accessGrants.token, token));
  if (!grant) return <ExpiredNotice title="This link isn't valid" body="Please check you copied the whole link, or contact us for a fresh one." />;
  if (grant.revoked) return <ExpiredNotice title="This link is no longer active" />;
  if (grant.startsAt > Date.now()) {
    return <ExpiredNotice title="This link isn't open yet" body="Please come back at the time shown above." startsAt={grant.startsAt} />;
  }
  if (grant.expiresAt < Date.now()) {
    await cleanupGrantDriveAccess(grant);
    return <ExpiredNotice title="This link has expired" body="Thank you for singing with us! Contact us if you need access again and we'll send a fresh link." />;
  }

  const [event] = await db.select().from(events).where(eq(events.id, grant.eventId));
  if (!event) return <ExpiredNotice title="This link isn't valid" body="Please check you copied the whole link, or contact us for a fresh one." />;

  return (
    <SessionGate token={token}>
      <LibraryShell
        nav={
          <>
            <span className="spk-navitem on" title="Songs">
              {NavIcons.library}
              <span className="spk-lbl">Songs</span>
            </span>
          </>
        }
        card={
          <div className="spk-acct">
            <p className="spk-acct-hi">Guest access</p>
            <p className="spk-acct-name" title={grant.clientName}>
              {grant.clientName}
            </p>
            <p className="spk-acct-left" style={{ marginTop: 10 }}>
              Expires{" "}
              <b>
                <LocalTime ms={grant.expiresAt} />
              </b>
            </p>
          </div>
        }
      >
        <AutoExpireWatcher expiresAt={grant.expiresAt} />
        <Suspense
          fallback={
            <div className="spk-loading" aria-busy>
              <div className="sk" style={{ width: 160, height: 14 }} />
              <div className="sk" style={{ width: "60%", height: 44, marginTop: 14 }} />
              <div className="sk" style={{ width: "100%", height: 58, marginTop: 28, borderRadius: 20 }} />
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="sk" style={{ width: `${70 - (i % 3) * 12}%`, height: 20, marginTop: 22 }} />
              ))}
            </div>
          }
        >
          <VideoSection
            driveFolderId={event.driveFolderId}
            clientName={grant.clientName}
            expiresAt={grant.expiresAt}
            grantToken={grant.token}
            eventName={event.name}
          />
        </Suspense>
      </LibraryShell>
    </SessionGate>
  );
}
