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

function ExpiredNotice({ message }: { message: string }) {
  return (
    <div style={{ maxWidth: 480, margin: "120px auto", padding: "0 24px", textAlign: "center" }}>
      <h1 style={{ fontFamily: "Archivo, sans-serif", fontSize: "1.4rem", marginBottom: 12 }}>
        {message}
      </h1>
      <p style={{ color: "var(--muted)" }}>
        If you think this is a mistake, contact us and we&apos;ll send a fresh link.
      </p>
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
  if (!grant) return <ExpiredNotice message="This link isn't valid." />;
  if (grant.revoked) return <ExpiredNotice message="This link has been revoked." />;
  if (grant.startsAt > Date.now()) {
    return <ExpiredNotice message="This link isn't active yet. Please check back at the scheduled time." />;
  }
  if (grant.expiresAt < Date.now()) {
    await cleanupGrantDriveAccess(grant);
    return <ExpiredNotice message="This link has expired." />;
  }

  const [event] = await db.select().from(events).where(eq(events.id, grant.eventId));
  if (!event) return <ExpiredNotice message="This link isn't valid." />;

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
