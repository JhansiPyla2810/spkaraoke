import crypto from "node:crypto";
import { getAccessTokenFromRefreshToken } from "@/lib/googleAuth";

// Optional: read Drive with a Google SERVICE ACCOUNT instead of the admin's
// own login. It never expires or gets disconnected the way a personal login
// can. Turned on by setting GOOGLE_SERVICE_ACCOUNT_JSON (the downloaded key
// file's contents, or the same base64-encoded) and sharing the songs folder
// with the service account's email as Viewer. If that is unset - or minting
// a token fails - the admin's login is used exactly as before.
function serviceAccount(): { client_email: string; private_key: string } | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const j = JSON.parse(text);
    if (typeof j.client_email === "string" && typeof j.private_key === "string") return j;
  } catch {
    // fall through - treated as not configured
  }
  return null;
}

async function getServiceAccountToken(sa: { client_email: string; private_key: string }): Promise<string> {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: process.env.GOOGLE_TOKEN_URL_OVERRIDE || "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(unsigned), sa.private_key).toString("base64url");
  const res = await fetch(process.env.GOOGLE_TOKEN_URL_OVERRIDE || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }),
  });
  if (!res.ok) throw new Error(`service account token ${res.status}`);
  const { access_token } = (await res.json()) as { access_token?: string };
  if (!access_token) throw new Error("service account token missing");
  return access_token;
}

async function mintToken(): Promise<string> {
  const sa = serviceAccount();
  if (sa) {
    try {
      return await getServiceAccountToken(sa);
    } catch (e) {
      console.error("[drive-token] service account failed, using admin login:", e instanceof Error ? e.message : e);
    }
  }
  return getAccessTokenFromRefreshToken();
}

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
    inFlight = mintToken()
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
