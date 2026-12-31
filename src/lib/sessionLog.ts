import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// app_session_log: who held a subscription's app session, and when. The
// shared-use check needs it because by the time an offline device reports its
// plays, it may already have signed in again and taken the session back.
// ended_at is NULL while the session is still open.
let ready: Promise<unknown> | null = null;
export function ensureSessionLog() {
  ready ??= db
    .run(
      sql.raw(`
        CREATE TABLE IF NOT EXISTS app_session_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subscriber_id INTEGER NOT NULL,
          device_id TEXT NOT NULL,
          started_at INTEGER NOT NULL,
          ended_at INTEGER
        )
      `)
    )
    .then(() => db.run(sql.raw("CREATE INDEX IF NOT EXISTS app_session_log_sub ON app_session_log (subscriber_id, started_at)")))
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}

// Never lets logging break sign-in or admin actions.
export async function logSessionStart(subscriberId: number, deviceId: string) {
  try {
    await ensureSessionLog();
    const now = Date.now();
    await db.run(sql`UPDATE app_session_log SET ended_at = ${now} WHERE subscriber_id = ${subscriberId} AND ended_at IS NULL`);
    await db.run(sql`INSERT INTO app_session_log (subscriber_id, device_id, started_at) VALUES (${subscriberId}, ${deviceId}, ${now})`);
    if (Math.random() < 0.02) await db.run(sql`DELETE FROM app_session_log WHERE started_at < ${now - 90 * 24 * 3600 * 1000}`);
  } catch (e) {
    console.error("[session-log] start failed:", e instanceof Error ? e.message : e);
  }
}

export async function logSessionEnd(by: { subscriberId?: number; deviceId?: string }) {
  try {
    await ensureSessionLog();
    const now = Date.now();
    if (by.subscriberId !== undefined) {
      await db.run(sql`UPDATE app_session_log SET ended_at = ${now} WHERE subscriber_id = ${by.subscriberId} AND ended_at IS NULL`);
    } else if (by.deviceId) {
      await db.run(sql`UPDATE app_session_log SET ended_at = ${now} WHERE device_id = ${by.deviceId} AND ended_at IS NULL`);
    }
  } catch (e) {
    console.error("[session-log] end failed:", e instanceof Error ? e.message : e);
  }
}

// Another device (not `deviceId`) held this subscription's session at time t.
export async function otherHolderAt(subscriberId: number, deviceId: string, t: number): Promise<string | null> {
  try {
    await ensureSessionLog();
    const r = await db.run(
      sql`SELECT device_id FROM app_session_log WHERE subscriber_id = ${subscriberId} AND device_id != ${deviceId} AND started_at < ${t} AND (ended_at IS NULL OR ended_at > ${t}) ORDER BY started_at DESC LIMIT 1`
    );
    return r.rows.length ? String((r.rows[0] as unknown as { device_id: string }).device_id) : null;
  } catch {
    return null;
  }
}
