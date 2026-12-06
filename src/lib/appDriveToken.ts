import { getAccessTokenFromRefreshToken } from "@/lib/googleAuth";

// App-only: reuses one Google access token for most of its life instead of
// asking Google for a new one on every request (a single download chunk
// used to trigger two). Tokens last an hour; we reuse for 50 minutes.
// The website's own event-link code keeps calling getAccessTokenFromRefreshToken
// directly and is deliberately untouched.
const TTL_MS = 50 * 60 * 1000;

let cached: { token: string; expiresAt: number } | null = null;
let inFlight: Promise<string> | null = null;

export async function getAppDriveToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  // Many requests arriving together share one refresh call.
  if (!inFlight) {
    inFlight = getAccessTokenFromRefreshToken()
      .then((token) => {
        cached = { token, expiresAt: Date.now() + TTL_MS };
        return token;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

export function forgetAppDriveToken() {
  cached = null;
}
