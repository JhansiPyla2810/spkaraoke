import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// app_diag: one row per diagnostic event the desktop app reports (download
// results and speeds, errors, playback problems, start-up health). Created on
// first use, like the other small tables. Old rows are pruned.
let ready: Promise<unknown> | null = null;
export function ensureDiagTable() {
  ready ??= db
    .run(
      sql.raw(`
        CREATE TABLE IF NOT EXISTS app_diag (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subscriber_id INTEGER NOT NULL,
          device_id TEXT NOT NULL DEFAULT '',
          app_version TEXT NOT NULL DEFAULT '',
          os TEXT NOT NULL DEFAULT '',
          kind TEXT NOT NULL,
          ok INTEGER NOT NULL DEFAULT 1,
          detail TEXT NOT NULL DEFAULT '',
          at INTEGER NOT NULL,
          received_at INTEGER NOT NULL
        )
      `)
    )
    .then(() => db.run(sql.raw("CREATE INDEX IF NOT EXISTS app_diag_at ON app_diag (received_at)")))
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}
