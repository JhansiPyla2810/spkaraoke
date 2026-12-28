import { unstable_cache } from "next/cache";
import { FOLDER_MIME, listChangedItems, listTreeWithAccessToken, type TreeFolder, type TreeVideo } from "@/lib/drive";
import { getAppDriveToken, forgetAppDriveToken } from "@/lib/appDriveToken";

// Listing a whole library from Drive takes ~8-10 s, so it is not done per visit:
//  1. The full tree (all videos + all sub-folders) lives in Next's shared data
//     cache (survives cold starts, shared by all instances) and is rebuilt in
//     the background about once an hour; stale copies are served instantly.
//  2. On top of that, every visit asks Drive one small question - "which videos
//     or folders changed since the list was built?" - and merges the answer in.
//     A song or folder added, renamed or removed in Drive shows up within
//     seconds, at the cost of one ~0.5 s call, made at most once every
//     DELTA_EVERY_MS.
export type Library = { videos: TreeVideo[]; folders: TreeFolder[] };
type Snapshot = { builtAt: number } & Library;

const FULL_REBUILD_SEC = 60 * 60;
const DELTA_EVERY_MS = 10 * 1000;
const SKEW_MS = 60 * 1000; // clock difference between us and Google

const fetchFull = unstable_cache(
  async (rootId: string): Promise<Snapshot> => {
    const builtAt = Date.now();
    return { builtAt, ...(await listTreeWithAccessToken(rootId, await getAppDriveToken())) };
  },
  ["drive-catalog-v4"],
  { revalidate: FULL_REBUILD_SEC, tags: ["drive-catalog"] },
);

export type Live = { builtAt: number; syncedAt: number; checkedAt: number; videos: Map<string, TreeVideo>; folders: Map<string, TreeFolder> };
const live = new Map<string, Live>();
const inFlight = new Map<string, Promise<Library>>();

const toLibrary = (st: Live): Library => ({ videos: [...st.videos.values()], folders: [...st.folders.values()] });

export function applyLibraryChanges(rootId: string, st: Live, changes: Awaited<ReturnType<typeof listChangedItems>>) {
  const known = (id: string) => id === rootId || st.folders.has(id);
  const removeFolder = (id: string) => {
    const gone = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const f of st.folders.values()) if (f.parentId && gone.has(f.parentId) && !gone.has(f.id)) (gone.add(f.id), (grew = true));
    }
    for (const g of gone) st.folders.delete(g);
    for (const v of [...st.videos.values()]) if (v.folderId && gone.has(v.folderId)) st.videos.delete(v.id);
  };

  // Folders first (a new folder may sit inside another new folder, so repeat).
  const folderChanges = changes.filter((c) => c.mimeType === FOLDER_MIME);
  for (const c of folderChanges) if (c.trashed) removeFolder(c.id);
  for (let pass = 0; pass < 6; pass++) {
    let added = false;
    for (const c of folderChanges) {
      if (c.trashed) continue;
      const parent = c.parents?.find(known);
      if (parent) {
        const next = { id: c.id, name: c.name, parentId: parent === rootId ? null : parent };
        const prev = st.folders.get(c.id);
        if (!prev) added = true;
        st.folders.set(c.id, next);
      } else if (st.folders.has(c.id)) {
        removeFolder(c.id); // moved out of the library
      }
    }
    if (!added) break;
  }

  for (const c of changes) {
    if (c.mimeType === FOLDER_MIME) continue;
    const parent = c.trashed ? undefined : c.parents?.find(known);
    if (!parent) {
      st.videos.delete(c.id);
      continue;
    }
    st.videos.set(c.id, {
      id: c.id,
      name: c.name,
      mimeType: c.mimeType,
      copyRequiresWriterPermission: c.copyRequiresWriterPermission,
      folderId: parent === rootId ? null : parent,
    });
  }
}

async function refresh(rootId: string, force = false): Promise<Library> {
  const base = await fetchFull(rootId);
  let st = live.get(rootId);
  if (!st || st.builtAt !== base.builtAt) {
    st = {
      builtAt: base.builtAt,
      syncedAt: base.builtAt,
      checkedAt: 0,
      videos: new Map(base.videos.map((v) => [v.id, v])),
      folders: new Map(base.folders.map((f) => [f.id, f])),
    };
  }
  if (!force && Date.now() - st.checkedAt < DELTA_EVERY_MS) {
    live.set(rootId, st);
    return toLibrary(st);
  }
  try {
    const startedAt = Date.now();
    const changes = await listChangedItems(await getAppDriveToken(), new Date(st.syncedAt - SKEW_MS).toISOString());
    if (changes.length) applyLibraryChanges(rootId, st, changes);
    st.syncedAt = startedAt;
  } catch {
    // Drive hiccup: keep the list we have and try again shortly.
  }
  st.checkedAt = Date.now();
  live.set(rootId, st);
  return toLibrary(st);
}

// Videos and folders for a library root (an event folder or All Songs).
export async function listAppLibrary(rootId: string): Promise<Library> {
  let pending = inFlight.get(rootId);
  if (!pending) {
    // If Drive rejects the reused token (expired or revoked early), drop it
    // and try once more with a fresh one instead of failing for up to 50 min.
    pending = refresh(rootId)
      .catch((e) => {
        if (!/\(401\)/.test(String(e?.message))) throw e;
        forgetAppDriveToken();
        return refresh(rootId);
      })
      .finally(() => inFlight.delete(rootId));
    inFlight.set(rootId, pending);
  }
  try {
    return await pending;
  } catch (e) {
    const prev = live.get(rootId);
    if (prev) return toLibrary(prev);
    throw e;
  }
}

// Every video under the root, folders ignored (callers that just need songs).
export async function listAppCatalog(rootId: string) {
  return (await listAppLibrary(rootId)).videos;
}

// Is one of these Drive parent folders part of this library? Used before
// streaming or downloading a file, so a valid session can only ever reach
// files that are really in the library (any sub-folder depth). A miss
// triggers one fresh change check, in case the folder was only just added.
export async function parentsInLibrary(rootId: string, parents: string[] | undefined): Promise<boolean> {
  if (!parents?.length) return false;
  const lib = await listAppLibrary(rootId);
  const ids = new Set([rootId, ...lib.folders.map((f) => f.id)]);
  if (parents.some((p) => ids.has(p))) return true;
  const fresh = await refresh(rootId, true).catch(() => null);
  if (!fresh) return false;
  const ids2 = new Set([rootId, ...fresh.folders.map((f) => f.id)]);
  return parents.some((p) => ids2.has(p));
}

// For the admin "Songs health" panel.
export function catalogStats(rootId: string) {
  const st = live.get(rootId);
  return st ? { count: st.videos.size, folders: st.folders.size, builtAt: st.builtAt, checkedAt: st.checkedAt } : null;
}
