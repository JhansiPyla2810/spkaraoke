import { unstable_cache } from "next/cache";
import { listChangedVideos, listVideosWithAccessToken } from "@/lib/drive";
import { getAppDriveToken } from "@/lib/appDriveToken";

// Listing the whole 6,000-song folder from Drive takes ~8-10 s, so it is not
// done per visit:
//  1. The full list lives in Next's shared data cache (survives cold starts,
//     shared by all instances) and is rebuilt in the background about once an
//     hour; stale copies are served instantly meanwhile.
//  2. On top of that, every visit asks Drive one small question - "which
//     videos changed since the list was built?" - and merges the answer in.
//     So a song added (or removed/renamed) in Drive shows up within seconds,
//     at the cost of one ~0.3 s call, made at most once every DELTA_EVERY_MS.
type Entry = Awaited<ReturnType<typeof listVideosWithAccessToken>>;
type Snapshot = { builtAt: number; videos: Entry };

const FULL_REBUILD_SEC = 60 * 60;
const DELTA_EVERY_MS = 10 * 1000;
const SKEW_MS = 60 * 1000; // clock difference between us and Google

const fetchFull = unstable_cache(
  async (folderId: string): Promise<Snapshot> => {
    const builtAt = Date.now();
    return { builtAt, videos: await listVideosWithAccessToken(folderId, await getAppDriveToken()) };
  },
  ["drive-catalog-v2"],
  { revalidate: FULL_REBUILD_SEC, tags: ["drive-catalog"] },
);

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const live = new Map<string, { builtAt: number; syncedAt: number; checkedAt: number; videos: Entry }>();
const inFlight = new Map<string, Promise<Entry>>();

async function refresh(folderId: string): Promise<Entry> {
  const base = await fetchFull(folderId);
  let st = live.get(folderId);
  if (!st || st.builtAt !== base.builtAt) {
    st = { builtAt: base.builtAt, syncedAt: base.builtAt, checkedAt: 0, videos: base.videos };
  }
  if (Date.now() - st.checkedAt < DELTA_EVERY_MS) {
    live.set(folderId, st);
    return st.videos;
  }
  try {
    const startedAt = Date.now();
    const changes = await listChangedVideos(
      folderId,
      await getAppDriveToken(),
      new Date(st.syncedAt - SKEW_MS).toISOString(),
    );
    let videos = st.videos;
    if (changes.length) {
      const byId = new Map(videos.map((v) => [v.id, v]));
      for (const c of changes) {
        if (c.trashed) byId.delete(c.id);
        else byId.set(c.id, { id: c.id, name: c.name, mimeType: c.mimeType, copyRequiresWriterPermission: c.copyRequiresWriterPermission });
      }
      videos = [...byId.values()].sort((a, b) => collator.compare(a.name, b.name));
    }
    st = { ...st, videos, syncedAt: startedAt, checkedAt: Date.now() };
  } catch {
    // Drive hiccup: keep the list we have and try again shortly.
    st = { ...st, checkedAt: Date.now() };
  }
  live.set(folderId, st);
  return st.videos;
}

export async function listAppCatalog(folderId: string): Promise<Entry> {
  let pending = inFlight.get(folderId);
  if (!pending) {
    pending = refresh(folderId).finally(() => inFlight.delete(folderId));
    inFlight.set(folderId, pending);
  }
  try {
    return await pending;
  } catch (e) {
    const prev = live.get(folderId);
    if (prev) return prev.videos;
    throw e;
  }
}

// For the admin "Songs health" panel.
export function catalogStats(folderId: string) {
  const st = live.get(folderId);
  return st ? { count: st.videos.length, builtAt: st.builtAt, checkedAt: st.checkedAt } : null;
}
