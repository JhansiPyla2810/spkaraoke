export type DriveVideoFile = {
  id: string;
  name: string;
  mimeType: string;
};

// Extracts a Drive folder ID from a pasted share link, or returns the input
// as-is if it already looks like a bare ID.
export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch) return folderMatch[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch) return idParamMatch[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  return null;
}


// Lists videos using an OAuth access token (rather than the read-only API
// key) — this is what lets us see/list files in a folder that is NOT
// link-shared (restricted to specific people), since an API key alone has
// no identity and can only read publicly-shared content.
export async function listVideosWithAccessToken(
  folderId: string,
  accessToken: string
): Promise<(DriveVideoFile & { copyRequiresWriterPermission?: boolean })[]> {
  const files: (DriveVideoFile & { copyRequiresWriterPermission?: boolean })[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and (mimeType contains 'video/' or mimeType contains 'audio/') and trashed = false`,
      fields: 'nextPageToken,files(id,name,mimeType,copyRequiresWriterPermission)',
      orderBy: 'name_natural',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Drive API error (${res.status}): ${body}`);
    }
    const data = (await res.json()) as {
      files?: (DriveVideoFile & { copyRequiresWriterPermission?: boolean })[];
      nextPageToken?: string;
    };
    files.push(...(data.files ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);

  return files;
}

// Cheap "what changed" query: videos in the folder modified since a time,
// including trashed ones so the caller can drop them. One small Drive call.
export async function listChangedVideos(
  folderId: string,
  accessToken: string,
  sinceIso: string
): Promise<((DriveVideoFile & { copyRequiresWriterPermission?: boolean }) & { trashed?: boolean })[]> {
  const out: ((DriveVideoFile & { copyRequiresWriterPermission?: boolean }) & { trashed?: boolean })[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and (mimeType contains 'video/' or mimeType contains 'audio/') and modifiedTime > '${sinceIso}'`,
      fields: 'nextPageToken,files(id,name,mimeType,copyRequiresWriterPermission,trashed)',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw new Error(`Drive API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { files?: typeof out; nextPageToken?: string };
    out.push(...(data.files ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
}

export const FOLDER_MIME = 'application/vnd.google-apps.folder';

export type TreeVideo = DriveVideoFile & { copyRequiresWriterPermission?: boolean; folderId: string | null };
export type TreeFolder = { id: string; name: string; parentId: string | null };

// Lists a folder AND every folder under it. Each folder is listed with its
// own call, several at a time, so a library split into sub-folders loads
// faster than one giant flat folder. Videos carry the folder they sit in
// (null = directly in the root); folders carry their parent (null = a
// top-level folder).
export async function listTreeWithAccessToken(
  rootId: string,
  accessToken: string
): Promise<{ videos: TreeVideo[]; folders: TreeFolder[] }> {
  const videos: TreeVideo[] = [];
  const folders: TreeFolder[] = [];
  const queue: string[] = [rootId];
  const CONCURRENCY = 8;

  async function listOne(folderId: string) {
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q: `'${folderId}' in parents and trashed = false and (mimeType contains 'video/' or mimeType contains 'audio/' or mimeType = '${FOLDER_MIME}')`,
        fields: 'nextPageToken,files(id,name,mimeType,copyRequiresWriterPermission)',
        orderBy: 'name_natural',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(`Drive API error (${res.status}): ${await res.text()}`);
      const data = (await res.json()) as {
        files?: (DriveVideoFile & { copyRequiresWriterPermission?: boolean })[];
        nextPageToken?: string;
      };
      const here = folderId === rootId ? null : folderId;
      for (const f of data.files ?? []) {
        if (f.mimeType === FOLDER_MIME) {
          folders.push({ id: f.id, name: f.name, parentId: here });
          queue.push(f.id);
        } else {
          videos.push({ ...f, folderId: here });
        }
      }
      pageToken = data.nextPageToken;
    } while (pageToken);
  }

  while (queue.length) {
    const batch = queue.splice(0, CONCURRENCY);
    await Promise.all(batch.map(listOne));
  }
  return { videos, folders };
}

// Cheap "what changed?" query across the whole Drive: videos and folders
// modified since a time, trashed ones included (with their parents) so the
// caller can add, rename and remove entries without re-listing everything.
export type ChangedItem = DriveVideoFile & {
  copyRequiresWriterPermission?: boolean;
  trashed?: boolean;
  parents?: string[];
};
export async function listChangedItems(accessToken: string, sinceIso: string): Promise<ChangedItem[]> {
  const out: ChangedItem[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: `(mimeType contains 'video/' or mimeType contains 'audio/' or mimeType = '${FOLDER_MIME}') and modifiedTime > '${sinceIso}'`,
      fields: 'nextPageToken,files(id,name,mimeType,copyRequiresWriterPermission,trashed,parents)',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) throw new Error(`Drive API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { files?: ChangedItem[]; nextPageToken?: string };
    out.push(...(data.files ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
}

export type DriveFileDetails = DriveVideoFile & { size?: string; copyRequiresWriterPermission?: boolean };

// Lists every file (not just videos) in a folder, for the admin file-manager.
export async function listFolderFiles(folderId: string, accessToken: string): Promise<DriveFileDetails[]> {
  const files: DriveFileDetails[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken,files(id,name,mimeType,size,copyRequiresWriterPermission)',
      orderBy: 'name_natural',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Drive API error (${res.status}): ${body}`);
    }
    const data = (await res.json()) as { files?: DriveFileDetails[]; nextPageToken?: string };
    files.push(...(data.files ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);

  return files;
}

// Starts a resumable upload session and returns the session URL. The actual
// file bytes are then PUT directly from the browser to that URL, bypassing
// our own server so large video uploads don't hit serverless body-size limits.
export async function createResumableUploadSession(
  folderId: string,
  fileName: string,
  mimeType: string,
  accessToken: string
): Promise<string> {
  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Upload-Content-Type': mimeType,
      },
      body: JSON.stringify({ name: fileName, parents: [folderId] }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Drive upload session error (${res.status}): ${body}`);
  }
  const location = res.headers.get('Location');
  if (!location) throw new Error('Drive did not return an upload session URL');
  return location;
}

export async function deleteFile(fileId: string, accessToken: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    const body = await res.text();
    throw new Error(`Drive delete error (${res.status}): ${body}`);
  }
}

export async function renameFile(fileId: string, newName: string, accessToken: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: newName }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Drive rename error (${res.status}): ${body}`);
  }
}

export type LockdownResult = {
  total: number;
  alreadyLocked: number;
  newlyLocked: number;
  failed: number;
  firstError?: string;
};

// Applies Drive's "viewers/commenters can't download, print, or copy"
// restriction to every video in a folder — the API equivalent of unchecking
// that box by hand on each file, done in bulk. Runs with a bounded
// concurrency (rather than one request at a time) since a folder can hold
// several thousand files — fully sequential would take minutes and risk
// being killed by the host's function timeout before it finishes.
const LOCKDOWN_CONCURRENCY = 10;
const MAX_ATTEMPTS = 5;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function lockdownFolderVideos(folderId: string, accessToken: string): Promise<LockdownResult> {
  // Includes videos inside sub-folders.
  const { videos: files } = await listTreeWithAccessToken(folderId, accessToken);

  const result: LockdownResult = { total: files.length, alreadyLocked: 0, newlyLocked: 0, failed: 0 };
  const pending = files.filter((f) => {
    if (f.copyRequiresWriterPermission) {
      result.alreadyLocked++;
      return false;
    }
    return true;
  });

  // Drive enforces a per-user rate limit — a plain one-shot PATCH per file
  // at any real concurrency runs into 403/429 "rate limit exceeded"
  // responses well before 6000 files are through. Retry those with
  // exponential backoff instead of counting them as permanent failures.
  async function lockOne(file: DriveVideoFile) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?supportsAllDrives=true`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ copyRequiresWriterPermission: true }),
      });
      if (res.ok) {
        result.newlyLocked++;
        return;
      }
      const retryable = res.status === 403 || res.status === 429 || res.status >= 500;
      const body = await res.text();
      if (retryable && attempt < MAX_ATTEMPTS) {
        await sleep(2 ** attempt * 300 + Math.random() * 300);
        continue;
      }
      result.failed++;
      console.error(`Lockdown failed for file ${file.id} (${res.status}): ${body}`);
      if (!result.firstError) result.firstError = `(${res.status}) ${body.slice(0, 300)}`;
      return;
    }
  }

  let next = 0;
  async function worker() {
    while (next < pending.length) {
      const file = pending[next++];
      await lockOne(file);
    }
  }
  await Promise.all(Array.from({ length: Math.min(LOCKDOWN_CONCURRENCY, pending.length) }, worker));

  return result;
}

// Grants a specific person viewer access to the event folder, by email —
// restricted Drive sharing, not "anyone with the link". Returns the
// permission ID so it can be revoked later (on manual revoke or expiry).
export async function grantFolderAccess(
  folderId: string,
  email: string,
  accessToken: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${folderId}/permissions?supportsAllDrives=true&sendNotificationEmail=false&fields=id`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: email }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Drive permission grant error (${res.status}): ${body}`);
  }
  const data = (await res.json()) as { id: string };
  return data.id;
}

export async function revokeFolderAccess(
  folderId: string,
  permissionId: string,
  accessToken: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${folderId}/permissions/${permissionId}?supportsAllDrives=true`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok && res.status !== 404) {
    const body = await res.text();
    throw new Error(`Drive permission revoke error (${res.status}): ${body}`);
  }
}

// Creates a new subfolder inside the designated parent "Events" folder, so
// an admin can set up an event entirely from our UI without ever touching
// Drive directly or needing their own access to the parent folder.
export async function createEventFolder(name: string, accessToken: string): Promise<string> {
  const parentId = process.env.DRIVE_PARENT_FOLDER_ID;
  if (!parentId) throw new Error('DRIVE_PARENT_FOLDER_ID env var is not set');

  const res = await fetch('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Drive folder create error (${res.status}): ${body}`);
  }
  const data = (await res.json()) as { id: string };
  return data.id;
}
