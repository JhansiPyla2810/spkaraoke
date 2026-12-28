import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { events, googleAuth } from "@/lib/schema";
import { catalogStats, listAppCatalog } from "@/lib/appCatalog";
import SubmitButton from "@/app/components/SubmitButton";
import LocalTime from "@/app/components/LocalTime";
import ConfirmSubmit from "../ConfirmSubmit";
import { refreshSongs, switchLibraryFolder } from "./actions";

export const dynamic = "force-dynamic";

export default async function SongsHealthPage({ searchParams }: { searchParams: Promise<{ switched?: string; switchError?: string }> }) {
  const sp = await searchParams;
  if (!(await isAuthed())) redirect("/admin");
  const [ev] = await db.select().from(events).where(eq(events.name, "All Songs"));
  const [auth] = await db.select().from(googleAuth).limit(1);

  let error: string | null = null;
  if (ev) {
    try {
      await listAppCatalog(ev.driveFolderId);
    } catch (e) {
      error = e instanceof Error ? e.message.slice(0, 200) : "Couldn't read Drive";
    }
  }
  const stats = ev ? catalogStats(ev.driveFolderId) : null;
  const row = (k: string, v: React.ReactNode, bad = false) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
      <span style={{ color: "var(--muted)" }}>{k}</span>
      <span style={{ fontWeight: 700, color: bad ? "#B02A37" : "var(--ink)", textAlign: "right" }}>{v}</span>
    </div>
  );

  return (
    <div className="adm-page">
      <h1>Songs health</h1>
      <div style={{ padding: "4px 20px", borderRadius: 12, background: "var(--surface)", border: "1px solid var(--line)", marginBottom: 20 }}>
        {row("Google Drive connected", auth ? "Yes" : "No - reconnect it", !auth)}
        {row("All Songs folder", ev ? "Set" : "Missing", !ev)}
        {row("Songs in the library", error ? "Couldn't load" : (stats?.count ?? "—").toLocaleString?.() ?? stats?.count, !!error)}
        {stats && stats.folders > 0 && row("Folders in the library", stats.folders)}
        {row("Full list last built", stats ? <LocalTime ms={stats.builtAt} /> : "—")}
        {row("Last checked for new songs", stats?.checkedAt ? <LocalTime ms={stats.checkedAt} /> : "—")}
        {error && row("Problem", error, true)}
      </div>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginBottom: 14 }}>
        New, renamed and deleted songs show up within about 10 seconds by themselves. The full list is rebuilt
        about once an hour. Use the button only if something looks wrong; it takes about 10 seconds.
      </p>
      <form action={refreshSongs}>
        <SubmitButton className="btn btn-primary" pendingLabel="Refreshing (about 10 s)...">Refresh songs now</SubmitButton>
      </form>

      <h2 style={{ fontSize: "1.05rem", margin: "34px 0 8px" }}>Library folder</h2>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginBottom: 12 }}>
        Everything the app and website show comes from one Drive folder
        {ev ? <> (now: <code>{ev.driveFolderId}</code>)</> : null}. To use a different folder, paste its link or ID here.
        The new folder stays protected like All Songs. Songs in a new folder are different Drive files, so offline
        downloads of the old songs stop working and are downloaded again.
      </p>
      {sp.switched && (() => {
        const [n, v, f] = sp.switched.split("|");
        return (
          <p style={{ padding: "12px 16px", borderRadius: 10, background: "#E6F4EA", color: "#1E6B35", marginBottom: 12, fontWeight: 600 }}>
            Switched to "{n}": {Number(v).toLocaleString()} songs in {f} folders.
          </p>
        );
      })()}
      {sp.switchError && (
        <p style={{ padding: "12px 16px", borderRadius: 10, background: "#FBE9EB", color: "#B02A37", marginBottom: 12, fontWeight: 600 }}>
          Not switched: {sp.switchError}
        </p>
      )}
      <form action={switchLibraryFolder} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <input
          name="folderId"
          required
          placeholder="Drive folder link or ID"
          style={{ flex: "1 1 320px", padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--ink)", font: "inherit" }}
        />
        <ConfirmSubmit
          className="btn btn-primary"
          title="Switch the library folder?"
          message="The app and website will start showing the songs in the new folder right away. Offline downloads of the old songs will stop working and need to be downloaded again."
          confirmLabel="Switch library"
          danger
        >
          Switch library folder
        </ConfirmSubmit>
      </form>
    </div>
  );
}
