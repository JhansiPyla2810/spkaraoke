import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { events, googleAuth } from "@/lib/schema";
import { catalogStats, listAppCatalog } from "@/lib/appCatalog";
import SubmitButton from "@/app/components/SubmitButton";
import LocalTime from "@/app/components/LocalTime";
import { refreshSongs } from "./actions";

export const dynamic = "force-dynamic";

export default async function SongsHealthPage() {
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
    </div>
  );
}
