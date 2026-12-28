"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { events } from "@/lib/schema";
import { isAuthed } from "@/lib/auth";
import { listAppCatalog } from "@/lib/appCatalog";
import { getAccessTokenFromRefreshToken } from "@/lib/googleAuth";
import { listTreeWithAccessToken } from "@/lib/drive";

// Throws away the saved song list and rebuilds it from Drive right now
// (takes about 10 seconds).
export async function refreshSongs() {
  if (!(await isAuthed())) return;
  const [ev] = await db.select().from(events).where(eq(events.name, "All Songs"));
  updateTag("drive-catalog");
  if (ev) await listAppCatalog(ev.driveFolderId).catch(() => {});
  revalidatePath("/admin/songs");
}

// Points the whole app library at a different Drive folder (the "All Songs"
// event's folder), keeps it protected, and rebuilds the song list. Checks the
// folder first: it must exist, be a folder and hold at least one video.
export async function switchLibraryFolder(formData: FormData) {
  if (!(await isAuthed())) return;
  const raw = String(formData.get("folderId") ?? "").trim();
  // Accept a pasted Drive link too.
  const folderId = (raw.match(/folders\/([A-Za-z0-9_-]+)/)?.[1] ?? raw).trim();
  const fail = (msg: string): never => redirect(`/admin/songs?switchError=${encodeURIComponent(msg)}`);
  if (!/^[A-Za-z0-9_-]{10,}$/.test(folderId)) fail("That doesn't look like a Drive folder ID or link.");

  const [ev] = await db.select().from(events).where(eq(events.name, "All Songs"));
  if (!ev) fail("The All Songs entry is missing.");
  if (ev.driveFolderId === folderId) fail("The library already uses that folder.");

  let name = "";
  let videos = 0;
  let folders = 0;
  try {
    const token = await getAccessTokenFromRefreshToken();
    const meta = await fetch(
      `https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,name,mimeType,trashed&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!meta.ok) throw new Error("Drive can't open that folder (wrong ID, or not shared with the connected account).");
    const m = (await meta.json()) as { name: string; mimeType: string; trashed?: boolean };
    if (m.mimeType !== "application/vnd.google-apps.folder" || m.trashed) throw new Error("That is not a folder (or it is in the bin).");
    name = m.name;
    const tree = await listTreeWithAccessToken(folderId, token);
    videos = tree.videos.length;
    folders = tree.folders.length;
  } catch (e) {
    fail(e instanceof Error ? e.message.slice(0, 200) : "Couldn't read that folder.");
  }
  if (videos === 0) fail("That folder has no videos in it, so I did not switch.");

  await db.update(events).set({ driveFolderId: folderId, isProtected: true }).where(eq(events.id, ev.id));
  updateTag("drive-catalog");
  await listAppCatalog(folderId).catch(() => {});
  revalidatePath("/admin/songs");
  revalidatePath("/admin/events");
  redirect(`/admin/songs?switched=${encodeURIComponent(`${name}|${videos}|${folders}`)}`);
}
