"use server";

import { revalidatePath, updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { events } from "@/lib/schema";
import { isAuthed } from "@/lib/auth";
import { listAppCatalog } from "@/lib/appCatalog";

// Throws away the saved song list and rebuilds it from Drive right now
// (takes about 10 seconds).
export async function refreshSongs() {
  if (!(await isAuthed())) return;
  const [ev] = await db.select().from(events).where(eq(events.name, "All Songs"));
  updateTag("drive-catalog");
  if (ev) await listAppCatalog(ev.driveFolderId).catch(() => {});
  revalidatePath("/admin/songs");
}
