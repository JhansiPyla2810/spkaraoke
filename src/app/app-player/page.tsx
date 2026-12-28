import { Suspense } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { events, subscribers } from "@/lib/schema";
import { checkAppSession, getSessionSubscriberId } from "@/lib/appAuth";
import AccessEndedNotice from "@/components/AccessEndedNotice";
import type { EndedCode } from "@/lib/accessEnded";
import AppVideoSection from "./AppVideoSection";
import LibraryNavButton from "@/components/LibraryNavButton";
import AppDownloadsLink from "@/components/AppDownloadsLink";
import LibraryShell, { NavIcons } from "@/components/LibraryShell";

const ALL_SONGS_EVENT_NAME = "All Songs";

const daysUntil = (ms: number) => Math.max(0, Math.ceil((ms - Date.now()) / 86400000));

function Message({ text }: { text: string }) {
  return (
    <div style={{ maxWidth: 480, margin: "120px auto", padding: "0 24px", textAlign: "center" }}>
      <p style={{ color: "var(--muted)" }}>{text}</p>
    </div>
  );
}

// Loaded inside the Electron app's main window after a successful
// /app-login - the session token travels as a query param here the same
// way it travels back to the app via the loopback callback. Independent of
// the website's own /watch/[token] page: different auth model (a
// subscription session, not a one-off grant), different catalog scope
// (always the full "All Songs" library).
export default async function AppPlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  if (!token) return <Message text="Missing session. Please sign in again from the app." />;

  const session = await checkAppSession(token);
  if (!session.ok) {
    // Same look as the working library (sidebar + card), with the same
    // "why" notice the home page shows, instead of a bare line of text.
    const code: EndedCode = session.reason === "not_subscribed" ? session.detail : "invalid_session";
    const subscriberId = await getSessionSubscriberId(token);
    const [who] = subscriberId ? await db.select().from(subscribers).where(eq(subscribers.id, subscriberId)) : [];
    const label = who?.name || who?.email || "";
    const status =
      code === "expired" ? "Subscription ended" : code === "suspended" ? "Subscription paused" : code === "invalid_session" ? "Signed out" : "Not active";
    return (
      <LibraryShell
        nav={
          <>
            <LibraryNavButton className="spk-navitem on" title="Library">
              {NavIcons.library}
              <span className="spk-lbl">Library</span>
            </LibraryNavButton>
            <AppDownloadsLink className="spk-navitem" title="Downloads">
              {NavIcons.downloads}
              <span className="spk-lbl">Downloads</span>
            </AppDownloadsLink>
            <a className="spk-navitem" title="Home" href={`/?token=${encodeURIComponent(token)}`}>
              {NavIcons.home}
              <span className="spk-lbl">Home</span>
            </a>
          </>
        }
        card={
          <div className="spk-acct">
            <p className="spk-acct-hi">Signed in as</p>
            <p className="spk-acct-name" title={label}>
              {label || "—"}
            </p>
            <p className="spk-acct-left" style={{ marginTop: 10 }}>
              <b>{status}</b>
            </p>
          </div>
        }
      >
        <div style={{ paddingTop: "12vh" }}>
          <AccessEndedNotice
            code={code}
            action={
              <a className="btn btn-primary" href={`/?token=${encodeURIComponent(token)}`}>
                Back to home
              </a>
            }
          />
        </div>
      </LibraryShell>
    );
  }

  const [subscriber] = await db.select().from(subscribers).where(eq(subscribers.id, session.subscriberId));
  const [event] = await db.select().from(events).where(eq(events.name, ALL_SONGS_EVENT_NAME));
  if (!event) return <Message text="The video catalog isn't set up yet." />;

  const expiresAt = session.status.expiresAt;
  const daysLeft = daysUntil(expiresAt);
  const who = subscriber?.name || subscriber?.email || "";

  return (
    <LibraryShell
      nav={
        <>
          <LibraryNavButton className="spk-navitem on" title="Library">
            {NavIcons.library}
            <span className="spk-lbl">Library</span>
          </LibraryNavButton>
          <AppDownloadsLink className="spk-navitem" title="Downloads">
            {NavIcons.downloads}
            <span className="spk-lbl">Downloads</span>
          </AppDownloadsLink>
          <a className="spk-navitem" title="Home" href={`/?token=${encodeURIComponent(token)}`}>
            {NavIcons.home}
            <span className="spk-lbl">Home</span>
          </a>
        </>
      }
      card={
        <div className="spk-acct">
          <p className="spk-acct-hi">Signed in as</p>
          <p className="spk-acct-name" title={who}>
            {who}
          </p>
          <div className="spk-acct-bar" aria-hidden>
            <span style={{ width: `${Math.min(100, Math.max(6, (daysLeft / 31) * 100))}%` }} />
          </div>
          <p className="spk-acct-left">
            <b>{daysLeft}</b> {daysLeft === 1 ? "day" : "days"} left · until{" "}
            {new Date(expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
          </p>
        </div>
      }
    >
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
        <AppVideoSection
          driveFolderId={event.driveFolderId}
          subscriberLabel={who}
          expiresAt={expiresAt}
          sessionToken={token}
          backendUrl=""
        />
      </Suspense>
    </LibraryShell>
  );
}
