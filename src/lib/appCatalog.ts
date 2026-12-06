import { listVideosWithAccessToken } from "@/lib/drive";
import { getAppDriveToken } from "@/lib/appDriveToken";

// App-only: the full catalog (~6,000 videos) takes about 7 seconds and six
// Drive calls to list, and used to be re-listed for every person on every
// app open. Share one copy for a couple of minutes instead, so a song added
// in Drive shows up within CATALOG_TTL_MS, not instantly.
const CATALOG_TTL_MS = 2 * 60 * 1000;

type Entry = Awaited<ReturnType<typeof listVideosWithAccessToken>>;
const cache = new Map<string, { at: number; videos: Entry }>();
const inFlight = new Map<string, Promise<Entry>>();

export async function listAppCatalog(folderId: string): Promise<Entry> {
  const hit = cache.get(folderId);
  if (hit && Date.now() - hit.at < CATALOG_TTL_MS) return hit.videos;

  let pending = inFlight.get(folderId);
  if (!pending) {
    pending = (async () => {
      const videos = await listVideosWithAccessToken(folderId, await getAppDriveToken());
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
