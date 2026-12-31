import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { eq } from "drizzle-orm";
import { checkAppSession } from "@/lib/appAuth";
import { db } from "@/lib/db";
import { appSessions } from "@/lib/schema";
import { ensureDiagTable } from "@/lib/diagTable";

// The desktop app reports diagnostic events here (batched). Nothing in here
// affects customers: bad input is dropped, volume is capped, and rows older
// than 30 days are deleted. No secrets or song contents are ever sent.
const MAX_EVENTS = 50;
const MAX_PER_HOUR = 600;
const KEEP_MS = 30 * 24 * 3600 * 1000;

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return NextResponse.json({ ok: false }, { status: 401 });
  const session = await checkAppSession(token);
  if (!session.ok) return NextResponse.json({ ok: false }, { status: 401 });

  let body: { events?: unknown; version?: unknown; os?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!Array.isArray(body.events) || body.events.length === 0) return NextResponse.json({ ok: false }, { status: 400 });

  await ensureDiagTable();
  const now = Date.now();
  const recent = await db.run(sql`SELECT COUNT(*) AS n FROM app_diag WHERE subscriber_id = ${session.subscriberId} AND received_at > ${now - 3600_000}`);
  const used = Number((recent.rows[0] as unknown as { n: number }).n) || 0;
  const room = Math.max(0, MAX_PER_HOUR - used);

  const [row] = await db.select().from(appSessions).where(eq(appSessions.sessionToken, token));
  const deviceId = row?.deviceId ?? "";
  const version = String(body.version ?? "").slice(0, 20);
  const os = String(body.os ?? "").slice(0, 40);

  let saved = 0;
  for (const raw of body.events.slice(0, Math.min(MAX_EVENTS, room))) {
    const e = raw as { kind?: unknown; ok?: unknown; at?: unknown; detail?: unknown };
    const kind = String(e?.kind ?? "");
    if (!/^[a-z0-9_]{2,40}$/.test(kind)) continue;
    let detail = "";
    try {
      detail = JSON.stringify(e.detail ?? {}).slice(0, 2000);
    } catch {}
    const at = Number(e.at);
    await db.run(sql`INSERT INTO app_diag (subscriber_id, device_id, app_version, os, kind, ok, detail, at, received_at)
      VALUES (${session.subscriberId}, ${deviceId}, ${version}, ${os}, ${kind}, ${e.ok === false ? 0 : 1}, ${detail}, ${Number.isFinite(at) ? at : now}, ${now})`);
    saved++;
  }
  if (Math.random() < 0.05) await db.run(sql`DELETE FROM app_diag WHERE received_at < ${now - KEEP_MS}`);
  return NextResponse.json({ ok: true, saved });
}
