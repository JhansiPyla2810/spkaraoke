import { listAppLibrary } from "@/lib/appCatalog";
import VideoGallery from "./VideoGallery";

// Fetching a large folder's video list (thousands of paginated Drive API
// calls for something like "All Songs") can take a few seconds — kept in
// its own async component behind a Suspense boundary so the sign-in gate
// above it can render immediately instead of waiting on this.
export default async function VideoSection({
  driveFolderId,
  clientName,
  expiresAt,
  grantToken,
  eventName,
}: {
  driveFolderId: string;
  clientName: string;
  expiresAt: number;
  grantToken: string;
  eventName: string;
}) {
  let videos: { id: string; name: string; folderId: string | null }[] = [];
  let folders: { id: string; name: string; parentId: string | null }[] = [];
  let loadError = false;
  try {
    ({ videos, folders } = await listAppLibrary(driveFolderId));
  } catch {
    loadError = true;
  }

  if (loadError) {
    return (
      <p style={{ color: "var(--muted)" }}>
        Couldn&apos;t load the videos right now. Please refresh, or contact us if this keeps happening.
      </p>
    );
  }

  if (videos.length === 0) {
    return <p style={{ color: "var(--muted)" }}>No videos have been added to this event yet.</p>;
  }

  return (
    <VideoGallery
      videos={videos}
      folders={folders}
      clientName={clientName}
      expiresAt={expiresAt}
      grantToken={grantToken}
      eventName={eventName}
    />
  );
}
