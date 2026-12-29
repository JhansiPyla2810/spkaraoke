import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

// offline_overlaps: one row each time a device reports offline plays that
// happened while a DIFFERENT device already held the subscription's session.
// Created on first use (no separate manual migration), like recording_events.
let ready: Promise<unknown> | null = null;
export function ensureOverlapTable() {
  ready ??= db
    .run(
      sql.raw(`
        CREATE TABLE IF NOT EXISTS offline_overlaps (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          subscriber_id INTEGER NOT NULL,
          device_id TEXT NOT NULL,
          other_device_id TEXT NOT NULL,
          play_count INTEGER NOT NULL,
          first_play_at INTEGER NOT NULL,
          last_play_at INTEGER NOT NULL,
          reported_at INTEGER NOT NULL,
          kind TEXT NOT NULL DEFAULT 'overlap'
        )
      `)
    )
    .catch((e) => {
      ready = null;
      throw e;
    });
  return ready;
}
