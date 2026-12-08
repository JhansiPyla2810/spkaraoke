import { unstable_cache } from "next/cache";
import { listVideosWithAccessToken } from "@/lib/drive";
import { getAppDriveToken } from "@/lib/appDriveToken";

// App-only: the full catalog (~6,000 videos) takes about 7 seconds and six
// Drive calls to list, and used to be re-listed for every person on every
// app open. Share one copy for a couple of minutes instead, so a song added
// in Drive shows up within CATALOG_TTL_MS, not instantly.
const CATALOG_TTL_MS = 2 * 60 * 1000;

type Entry = Awaited<ReturnType<typeof listVideosWithAccessToken>>;

// Listing the 6,000-song folder from Google Drive takes ~8-10 seconds, so the
// list is also kept in Next's shared data cache: it survives cold starts and
// is shared by every server instance. After CATALOG_REVALIDATE_SEC the old
// list is still served instantly while a fresh one is fetched in the
// background, so nobody waits on Drive after the very first load. Songs added
// in Drive appear within a few minutes. Tag "drive-catalog" can force a refresh.
const CATALOG_REVALIDATE_SEC = 5 * 60;
const fetchCatalog = unstable_cache(
  async (folderId: string): Promise<Entry> => listVideosWithAccessToken(folderId, await getAppDriveToken()),
  ["drive-catalog-v1"],
  { revalidate: CATALOG_REVALIDATE_SEC, tags: ["drive-catalog"] },
);
const cache = new Map<string, { at: number; videos: Entry }>();
const inFlight = new Map<string, Promise<Entry>>();

export async function listAppCatalog(folderId: string): Promise<Entry> {
  const hit = cache.get(folderId);
  if (hit && Date.now() - hit.at < CATALOG_TTL_MS) return hit.videos;

  let pending = inFlight.get(folderId);
  if (!pending) {
    pending = (async () => {
      const videos = await fetchCatalog(folderId);
      cache.set(folderId, { at: Date.now(), videos });
      return videos;
    })().finally(() => inFlight.delete(folderId));
    inFlight.set(folderId, pending);
  }
  try {
    return await pending;
  } catch (e) {
    // Drive hiccup: serve the last good copy rather than an error.
    if (hit) return hit.videos;
    throw e;
  }
}
