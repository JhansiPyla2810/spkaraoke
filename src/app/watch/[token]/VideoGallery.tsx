"use client";

import { useState } from "react";
import LibraryBrowser, { type Folder, type Video } from "@/components/LibraryBrowser";
import VideoPlayer from "./VideoPlayer";

// Event-link gallery: the shared library look, watch-only (no downloads).
export default function VideoGallery({
  videos,
  folders,
  clientName,
  expiresAt,
  grantToken,
  eventName,
}: {
  videos: Video[];
  folders?: Folder[];
  clientName: string;
  expiresAt: number;
  grantToken: string;
  eventName: string;
}) {
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);

  return (
    <div>
      <LibraryBrowser
        videos={videos}
        folders={folders}
        onOpen={setActiveVideo}
        recentKey="spk.recent.watch"
        kicker={`Hi ${clientName}, welcome to`}
        title={eventName}
      />

      {activeVideo && (
        <VideoPlayer
          streamUrl={`/api/stream/${activeVideo.id}?token=${grantToken}&tab=${encodeURIComponent(
            sessionStorage.getItem(`wtab_${grantToken}`) ?? ""
          )}`}
          title={activeVideo.name}
          clientName={clientName}
          expiresAt={expiresAt}
          onClose={() => setActiveVideo(null)}
        />
      )}
    </div>
  );
}
