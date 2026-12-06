import { createHttpClient, type PubSubHttpClient } from "@ably/pubsub-server";

// Server -> app "your access just changed" signal, sent over Ably so the app
// never has to poll. The message carries NO personal data - the app simply
// re-checks with this server, which stays the only source of truth, so a
// forged or missed message can't grant or keep access.
//
// Everything here is best-effort: if Ably isn't configured or is down, admin
// actions still succeed and the app falls back to its slow background check.

export function accessChannelName(subscriberId: number) {
  return `sub:${subscriberId}`;
}

let rest: PubSubHttpClient | null = null;
function getRest(): PubSubHttpClient | null {
  const key = process.env.ABLY_API_KEY;
  if (!key) return null;
  if (!rest) rest = createHttpClient({ key });
  return rest;
}

export function isRealtimeConfigured() {
  return !!process.env.ABLY_API_KEY;
}

export type AccessChangeReason =
  | "suspended"
  | "resumed"
  | "revoked"
  | "renewed"
  | "extended"
  | "deleted"
  | "signed_in_elsewhere"
  | "device_deactivated";

export async function notifyAccessChanged(subscriberId: number, reason: AccessChangeReason) {
  const client = getRest();
  if (!client) return;
  try {
    await Promise.race([
      client.channels.get(accessChannelName(subscriberId)).publish("access-changed", { reason }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000)),
    ]);
  } catch (e) {
    console.error("[realtime] publish failed:", e instanceof Error ? e.message : e);
  }
}

// A short-lived token that can ONLY listen to this one subscriber's channel.
export async function createListenToken(subscriberId: number) {
  const client = getRest();
  if (!client) return null;
  const channel = accessChannelName(subscriberId);
  const tokenRequest = await client.auth.createTokenRequest({
    clientId: String(subscriberId),
    capability: { [channel]: ["subscribe"] },
    ttl: 60 * 60 * 1000,
  });
  return { channel, tokenRequest };
}
