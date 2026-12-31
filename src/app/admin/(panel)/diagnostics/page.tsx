import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { subscribers } from "@/lib/schema";
import { ensureDiagTable } from "@/lib/diagTable";
import LocalTime from "@/app/components/LocalTime";

type Row = {
  id: number;
  subscriber_id: number;
  device_id: string;
  app_version: string;
  os: string;
  kind: string;
  ok: number;
  detail: string;
  at: number;
};

function parse(d: string): Record<string, unknown> {
  try {
    return JSON.parse(d) as Record<string, unknown>;
  } catch {
    return {};
  }
}

// One short readable line per event.
function brief(r: Row): string {
  const d = parse(r.detail);
  return Object.entries(d)
    .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join("  ")
    .slice(0, 400);
}

export default async function DiagnosticsPage({ searchParams }: { searchParams: Promise<{ kind?: string; errors?: string; who?: string }> }) {
  if (!(await isAuthed())) redirect("/admin");
  const sp = await searchParams;
  await ensureDiagTable();
  const since = Date.now() - 24 * 3600 * 1000;

  const subs = await db.select().from(subscribers);
  const email = new Map(subs.map((s) => [s.id, s.email]));
  const whoId = sp.who ? subs.find((s) => s.email.toLowerCase() === sp.who!.trim().toLowerCase())?.id : undefined;

  const dayRows = (await db.run(sql`SELECT * FROM app_diag WHERE received_at > ${since} ORDER BY received_at DESC LIMIT 3000`)).rows as unknown as Row[];

  // Summary (last 24 h)
  const dl = dayRows.filter((r) => r.kind === "download");
  const dlFail = dayRows.filter((r) => r.kind === "download_fail");
  let bytes = 0, ms = 0;
  const routes: Record<string, number> = {};
  for (const r of dl) {
    const d = parse(r.detail) as { bytes?: number; ms?: number; routes?: Record<string, number> };
    bytes += d.bytes ?? 0;
    ms += d.ms ?? 0;
    for (const [k, v] of Object.entries(d.routes ?? {})) routes[k] = (routes[k] ?? 0) + v;
  }
  const mbps = ms > 0 ? (bytes / 1048576) / (ms / 1000) : 0;
  const counts = new Map<string, number>();
  for (const r of dayRows) if (!r.ok) counts.set(r.kind, (counts.get(r.kind) ?? 0) + 1);
  const streams = dayRows.filter((r) => r.kind === "stream_start");
  const startMs = streams.map((r) => Number((parse(r.detail) as { ms?: number }).ms)).filter((n) => n > 0).sort((a, b) => a - b);
  const median = startMs.length ? startMs[Math.floor(startMs.length / 2)] : 0;

  // Table
  const kind = sp.kind && /^[a-z0-9_]+$/.test(sp.kind) ? sp.kind : "";
  const conds = [sql`1=1`];
  if (kind) conds.push(sql`kind = ${kind}`);
  if (sp.errors === "1") conds.push(sql`ok = 0`);
  if (whoId) conds.push(sql`subscriber_id = ${whoId}`);
  const where = sql.join(conds, sql` AND `);
  const rows = (await db.run(sql`SELECT * FROM app_diag WHERE ${where} ORDER BY received_at DESC LIMIT 300`)).rows as unknown as Row[];
  const kinds = [...new Set(dayRows.map((r) => r.kind))].sort();

  const card = (label: string, value: string) => (
    <div style={{ background: "var(--card, #fff)", border: "1px solid var(--line, #e5e5e5)", borderRadius: 10, padding: "10px 14px", minWidth: 130 }}>
      <div style={{ fontSize: ".72rem", color: "var(--muted)" }}>{label}</div>
      <div style={{ fontSize: "1.1rem", fontWeight: 700 }}>{value}</div>
    </div>
  );
  const routeText = Object.keys(routes).length ? Object.entries(routes).map(([k, v]) => `${k} ${v}`).join(" · ") : "none yet";

  return (
    <div className="adm-page">
      <h1>App diagnostics</h1>
      <p style={{ color: "var(--muted)", fontSize: ".85rem", marginBottom: 14 }}>
        What the desktop app reports from customers&rsquo; PCs: downloads (which server was used and how fast), errors,
        playback problems and start-up health. Kept 30 days. Use the filters to find one customer or only failures.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
        {card("Downloads OK (24h)", String(dl.length))}
        {card("Downloads failed (24h)", String(dlFail.length))}
        {card("Avg download speed", mbps ? `${mbps.toFixed(1)} MB/s` : "–")}
        {card("Chunks by server", routeText)}
        {card("Play start (median)", median ? `${(median / 1000).toFixed(1)} s` : "–")}
        {card("Errors (24h)", String([...counts.values()].reduce((a, b) => a + b, 0)))}
      </div>
      {counts.size > 0 && (
        <p style={{ fontSize: ".8rem", marginBottom: 14 }}>
          Errors by type: {[...counts.entries()].map(([k, v]) => `${k} (${v})`).join(", ")}
        </p>
      )}

      <form method="get" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14, alignItems: "center" }}>
        <select name="kind" defaultValue={kind} style={{ padding: 6 }}>
          <option value="">All types</option>
          {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <input name="who" defaultValue={sp.who ?? ""} placeholder="customer email" style={{ padding: 6, minWidth: 220 }} />
        <label style={{ fontSize: ".85rem" }}><input type="checkbox" name="errors" value="1" defaultChecked={sp.errors === "1"} /> only failures</label>
        <button type="submit" style={{ padding: "6px 14px" }}>Filter</button>
      </form>

      <div className="songtable-wrap">
        <table>
          <thead>
            <tr><th>When</th><th>Customer</th><th>App</th><th>Type</th><th>Details</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={5}><div className="emptystate">Nothing reported yet.</div></td></tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontSize: ".78rem", color: "var(--muted)", whiteSpace: "nowrap" }}><LocalTime ms={r.at} /></td>
                  <td style={{ fontSize: ".82rem" }}>{email.get(r.subscriber_id) ?? "(deleted)"}</td>
                  <td style={{ fontSize: ".75rem", color: "var(--muted)" }}>{r.app_version}<br />{r.os}</td>
                  <td style={{ fontSize: ".82rem", fontWeight: 700, color: r.ok ? "inherit" : "#B02A37" }}>{r.kind}{r.ok ? "" : " ✗"}</td>
                  <td style={{ fontSize: ".75rem", fontFamily: "monospace", wordBreak: "break-word" }}>{brief(r)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
