// The ONE place that decides where the subscriber app fetches video bytes
// from. By default that is this site's own stream route. With
// NEXT_PUBLIC_USE_VIDEO_WORKER=1 the app first asks for a short-lived ticket
// and streams from the video Worker instead - and if the ticket can't be
// had for any reason other than the subscription ending, it quietly falls
// back to this site's route, so a Worker problem never stops playback.

export class VideoSessionEnded extends Error {}

const USE_WORKER = process.env.NEXT_PUBLIC_USE_VIDEO_WORKER === "1";

// This site's own stream route (also the fallback).
export function appVideoUrl(backendUrl: string, videoId: string, sessionToken: string): string {
  return `${backendUrl}/api/app/stream/${videoId}?token=${encodeURIComponent(sessionToken)}`;
}

// The address to play a video from right now. Throws VideoSessionEnded if
// the subscription is no longer valid.
export async function resolveAppVideoUrl(backendUrl: string, videoId: string, sessionToken: string, alt = false): Promise<string> {
  const fallback = appVideoUrl(backendUrl, videoId, sessionToken);
  if (!USE_WORKER) return fallback;
  try {
    const res = await fetch(`${backendUrl}/api/app/video-ticket/${videoId}${alt ? "?alt=1" : ""}`, {
      headers: { Authorization: `Bearer ${sessionToken}` },
      cache: "no-store",
    });
    if (res.status === 401) throw new VideoSessionEnded();
    if (!res.ok) return fallback;
    const { url } = (await res.json()) as { url?: string };
    return url || fallback;
  } catch (e) {
    if (e instanceof VideoSessionEnded) throw e;
    return fallback;
  }
}

// Where the player asks for a video's length when the stream doesn't state it.
export function appVideoInfoUrl(backendUrl: string, videoId: string, sessionToken: string): string {
  return `${backendUrl}/api/app/video-info/${videoId}?token=${encodeURIComponent(sessionToken)}`;
}
