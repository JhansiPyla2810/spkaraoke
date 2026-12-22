import { parentsInLibrary } from "@/lib/appCatalog";

// Is this Drive file inside the All Songs folder? Used before streaming a
// file or issuing a ticket for it - without it, a valid session could ask
// for any file ID. A playing video makes several requests, so a positive
// answer is remembered for a few minutes.
const TTL_MS = 5 * 60 * 1000;
const known = new Map<string, number>(); // `${folder}:${file}` -> expiry

export async function fileInCatalog(fileId: string, folderId: string, accessToken: string): Promise<boolean> {
  const key = `${folderId}:${fileId}`;
  const until = known.get(key);
  if (until && until > Date.now()) return true;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=parents&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return false;
  const meta = (await res.json()) as { parents?: string[] };
  if (!(await parentsInLibrary(folderId, meta.parents))) return false;
  if (known.size > 2000) known.clear();
  known.set(key, Date.now() + TTL_MS);
  return true;
}
