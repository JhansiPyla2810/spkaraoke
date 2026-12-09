import { sql } from "drizzle-orm";
import { db } from "../src/lib/db";

async function main() {
  await db.run(
    sql.raw(`
      CREATE TABLE IF NOT EXISTS recording_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subscriber_id INTEGER NOT NULL,
        device_id TEXT NOT NULL,
        detected TEXT NOT NULL,
        detected_at INTEGER NOT NULL
      )
    `)
  );
  console.log("recording_events table ready");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
