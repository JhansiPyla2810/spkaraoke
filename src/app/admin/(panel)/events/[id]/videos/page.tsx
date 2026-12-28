import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { events } from "@/lib/schema";
import { getDriveConnectionStatus, getAccessTokenFromRefreshToken } from "@/lib/googleAuth";
import { listFolderFiles } from "@/lib/drive";
import { lockdownEvent } from "../../actions";
import VideoManager from "./VideoManager";
import SubmitButton from "@/app/components/SubmitButton";

export const dynamic = "force-dynamic";

export default async function EventVideosPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/admin");

  const { id } = await params;
  const eventId = Number(id);
  const [event] = await db.select().from(events).where(eq(events.id, eventId));
  if (!event) notFound();

  const driveStatus = await getDriveConnectionStatus();
  const connected = driveStatus === "ok";

  let files: { id: string; name: string; mimeType: string; size?: string; copyRequiresWriterPermission?: boolean }[] = [];
  let loadError = false;
  if (connected) {
    try {
      const accessToken = await getAccessTokenFromRefreshToken();
      files = await listFolderFiles(event.driveFolderId, accessToken);
    } catch {
      loadError = true;
    }
  }

  const unlocked = files.filter((f) => (f.mimeType.startsWith("video/") || f.mimeType.startsWith("audio/")) && !f.copyRequiresWriterPermission).length;

  return (
    <div className="adm-page">
      <p style={{ fontSize: ".82rem", marginBottom: 8 }}>
        <Link href={`/admin/events/${event.id}`} style={{ color: "var(--muted)", textDecoration: "none" }}>
          ← {event.name}
        </Link>
      </p>
      <h1>
        Manage videos — {event.name}
      </h1>

      {(unlocked > 0 || !event.lockedDownAt) && (
        <div
          style={{
            border: "1px solid var(--line, rgba(128,128,128,.35))",
            background: "var(--surface)",
            borderRadius: 10,
            padding: "10px 16px",
            marginBottom: 20,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <span style={{ color: "var(--muted)", fontWeight: 600, fontSize: ".88rem" }}>
            {unlocked > 0
              ? `Lockdown pending for ${unlocked} song${unlocked === 1 ? "" : "s"}. Keep uploading, then lock down once before sharing a client link.`
              : "Lock down once before sharing a client link."}
          </span>
          <form action={lockdownEvent}>
            <input type="hidden" name="eventId" value={event.id} />
            <SubmitButton className="btn btn-primary" pendingLabel="Locking down..." disabled={!connected}>
              Lock down videos
            </SubmitButton>
          </form>
        </div>
      )}

      {driveStatus === "expired" && (
        <p style={{ color: "#B02A37", fontWeight: 700, fontSize: ".85rem" }}>
          ⚠ Google Drive connection has expired —{" "}
          <Link href="/admin/events" style={{ color: "#B02A37", textDecoration: "underline" }}>
            reconnect it
          </Link>{" "}
          before continuing.
        </p>
      )}
      {driveStatus === "none" && (
        <p style={{ color: "var(--muted)", fontSize: ".85rem" }}>
          <Link href="/admin/events" style={{ color: "var(--accent)", fontWeight: 700 }}>
            Connect Google Drive
          </Link>{" "}
          first to upload, rename, or delete videos here.
        </p>
      )}

      {connected && loadError && (
        <p style={{ color: "#B02A37", fontSize: ".9rem" }}>
          Couldn&apos;t load this folder&apos;s files. Try reconnecting Google Drive.
        </p>
      )}

      {connected && !loadError && <VideoManager eventId={event.id} files={files} />}
    </div>
  );
}
