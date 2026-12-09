import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// Creates the recording_events table if it doesn't exist yet (safe to run any
// number of times), so a deploy never needs a separate manual migration.
let ready: Promise<unknown> | null = null;
export function ensureRecordingTable() {
  ready ??= db
    .run(
      sql.raw(`
        CREATE TABLE IF NOT EXISTS recording_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subscriber_id INTEGER NOT NULL,
          device_id TEXT NOT NULL,
          detected TEXT NOT NULL,
          detected_at INTEGER NOT NULL
        )
      `)
    )
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}
