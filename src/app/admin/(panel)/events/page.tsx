import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, inArray } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { events } from "@/lib/schema";
import { getDriveConnectionStatus } from "@/lib/googleAuth";
import { createEvent, deleteEvent, protectEvent } from "./actions";
import SubmitButton from "@/app/components/SubmitButton";

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ google_connected?: string; google_error?: string; create_error?: string }>;
}) {
  if (!(await isAuthed())) redirect("/admin");

  let allEvents = await db.select().from(events).orderBy(desc(events.id));
  // An event that points at the same Drive folder as a protected one (the song
  // library) is the library too, so it gets the same protection automatically.
  const libraryFolders = new Set(allEvents.filter((e) => e.isProtected).map((e) => e.driveFolderId));
  const toProtect = allEvents.filter((e) => !e.isProtected && libraryFolders.has(e.driveFolderId));
  if (toProtect.length) {
    await db.update(events).set({ isProtected: true }).where(inArray(events.id, toProtect.map((e) => e.id)));
    allEvents = allEvents.map((e) => (libraryFolders.has(e.driveFolderId) ? { ...e, isProtected: true } : e));
  }
  const driveStatus = await getDriveConnectionStatus();
  const connected = driveStatus === "ok";
  const { google_connected, google_error, create_error } = await searchParams;

  return (
    <div className="adm-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28, flexWrap: "wrap", gap: 10 }}>
        <h1>
          Events ({allEvents.length})
        </h1>
      </div>

      {google_connected && (
        <p style={{ color: "var(--good)", fontWeight: 700, marginBottom: 16 }}>
          ✓ Google Drive connected — you can now use &quot;Lock down videos&quot; on any event.
        </p>
      )}
      {google_error && (
        <p style={{ color: "#B02A37", fontWeight: 700, marginBottom: 16 }}>
          Something went wrong connecting Google Drive. Try again.
        </p>
      )}
      {create_error === "bad_link" && (
        <p style={{ color: "#B02A37", fontWeight: 700, marginBottom: 16 }}>
          Couldn&apos;t read a folder ID from that link. Paste the full Drive folder share link.
        </p>
      )}
      {create_error && create_error !== "bad_link" && (
        <p style={{ color: "#B02A37", fontWeight: 700, marginBottom: 16 }}>
          Couldn&apos;t create the event&apos;s Drive folder. Make sure Google Drive is connected
          and try again.
        </p>
      )}

      <div
        style={{
          border: "1px solid var(--line)",
          borderRadius: 10,
          padding: "14px 18px",
          marginBottom: 20,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <span style={{ fontSize: ".9rem", color: driveStatus === "expired" ? "#B02A37" : undefined, fontWeight: driveStatus === "expired" ? 700 : undefined }}>
          {driveStatus === "ok" && <>✓ Google Drive is connected for bulk video lockdown.</>}
          {driveStatus === "expired" && (
            <>⚠ Google Drive connection has expired — reconnect to restore lockdown/upload/links.</>
          )}
          {driveStatus === "none" && (
            <>Connect Google Drive to enable one-click &quot;Lock down videos&quot; per event.</>
          )}
        </span>
        <a className="btn btn-ghost" href="/api/google/oauth/start">
          {driveStatus === "none" ? "Connect Google Drive" : "Reconnect"}
        </a>
      </div>

      <p style={{ color: "var(--muted)", fontSize: ".88rem", marginBottom: 20, maxWidth: "62ch" }}>
        Name the event and either leave the folder field blank (we&apos;ll create a matching folder
        automatically inside your connected Drive account&apos;s Events folder) or paste an existing
        Drive folder link to use that one instead. Upload videos from &quot;Manage videos&quot; on the
        event page, or directly in Drive. Each client is granted access to only their own event&apos;s
        folder when you generate their link, and that access is removed automatically when it&apos;s
        revoked or expires.
      </p>

      <form
        action={createEvent}
        style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 32, alignItems: "end" }}
      >
        <div className="form-row" style={{ marginBottom: 0, flex: "1 1 180px" }}>
          <label htmlFor="name">Event name</label>
          <input id="name" name="name" required style={{ width: "100%" }} />
        </div>
        <div className="form-row" style={{ marginBottom: 0, flex: "2 1 240px" }}>
          <label htmlFor="folderLink">Existing Drive folder link (optional)</label>
          <input
            id="folderLink"
            name="folderLink"
            placeholder="https://drive.google.com/drive/folders/..."
            style={{ width: "100%" }}
          />
        </div>
        <SubmitButton className="btn btn-primary" pendingLabel="Creating...">Create event folder</SubmitButton>
      </form>

      <div className="songtable-wrap">
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Drive folder</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {allEvents.length === 0 ? (
              <tr>
                <td colSpan={3}>
                  <div className="emptystate">No events yet.</div>
                </td>
              </tr>
            ) : (
              allEvents.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`/admin/events/${e.id}`} style={{ color: "var(--accent)", fontWeight: 700, textDecoration: "none" }}>
                      {e.name}
                    </Link>
                  </td>
                  <td style={{ fontSize: ".82rem" }}>
                    <a
                      href={`https://drive.google.com/drive/folders/${e.driveFolderId}`}
                      target="_blank"
                      rel="noopener"
                      style={{ color: "var(--accent)" }}
                    >
                      Open in Drive
                    </a>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                      {e.isProtected ? (
                        <span style={{ color: "var(--accent-warm)", fontWeight: 700, fontSize: ".85rem" }}>
                          🔒 Protected
                        </span>
                      ) : (
                        <>
                        <form action={protectEvent}>
                          <input type="hidden" name="id" value={e.id} />
                          <SubmitButton
                            pendingLabel="Protecting..."
                            style={{ background: "none", border: "none", color: "var(--accent-warm)", cursor: "pointer", fontWeight: 700 }}
                          >
                            🔒 Protect
                          </SubmitButton>
                        </form>
                        <form action={deleteEvent}>
                          <input type="hidden" name="id" value={e.id} />
                          <SubmitButton
                            pendingLabel="Deleting..."
                            style={{ background: "none", border: "none", color: "#B02A37", cursor: "pointer", fontWeight: 700 }}
                          >
                            Delete
                          </SubmitButton>
                        </form>
                        </>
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
