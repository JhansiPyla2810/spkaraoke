import { listAppLibrary } from "@/lib/appCatalog";
import AppVideoGallery from "./AppVideoGallery";

// Same reasoning as the website's VideoSection: listing a large folder can
// take a few seconds, kept behind its own Suspense boundary so the rest of
// the page (header, sign-in state) renders immediately.
export default async function AppVideoSection({
  driveFolderId,
  subscriberLabel,
  expiresAt,
  sessionToken,
  backendUrl,
}: {
  driveFolderId: string;
  subscriberLabel: string;
  expiresAt: number;
  sessionToken: string;
  backendUrl: string;
}) {
  let videos: { id: string; name: string; folderId: string | null }[] = [];
  let folders: { id: string; name: string; parentId: string | null }[] = [];
  let loadError = false;
  try {
    ({ videos, folders } = await listAppLibrary(driveFolderId));
  } catch (e) {
    console.error("[app-player] video list failed:", e instanceof Error ? e.message : e);
    loadError = true;
  }

  if (loadError) {
    return (
      <p style={{ color: "var(--muted)" }}>
        The videos are temporarily unavailable. We&apos;re looking into it — please try again in a little while, or contact us if this keeps happening.
      </p>
    );
  }

  if (videos.length === 0) {
    return <p style={{ color: "var(--muted)" }}>No videos are available yet.</p>;
  }

  return (
    <AppVideoGallery
      videos={videos}
      folders={folders}
      subscriberLabel={subscriberLabel}
      expiresAt={expiresAt}
      sessionToken={sessionToken}
      backendUrl={backendUrl}
    />
  );
}
