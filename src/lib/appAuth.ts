import crypto from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSessions } from "@/lib/schema";
import { getSubscriptionStatus, type SubscriptionStatus } from "@/lib/subscriptions";
import { logSessionStart } from "@/lib/sessionLog";
import { notifyAccessChanged } from "@/lib/realtime";

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export type AppSessionCheck =
  | { ok: true; subscriberId: number; status: SubscriptionStatus & { active: true } }
  | { ok: false; reason: "invalid_session" }
  | { ok: false; reason: "not_subscribed"; detail: "none" | "expired" | "suspended" | "revoked" };

// Validates a bearer token from the Electron app against the single active
// session row for its subscriber (logging in elsewhere deletes this row -
// see login() below - so a stale token here means "signed in somewhere
// else since", not just "never logged in").
export async function checkAppSession(sessionToken: string): Promise<AppSessionCheck> {
  const [session] = await db.select().from(appSessions).where(eq(appSessions.sessionToken, sessionToken));
  if (!session) return { ok: false, reason: "invalid_session" };

  const status = await getSubscriptionStatus(session.subscriberId);
  if (!status.active) return { ok: false, reason: "not_subscribed", detail: status.reason };

  // "Last seen" is informational: write it at most once a minute, not on
  // every check.
  if (Date.now() - session.lastSeenAt > 60_000) {
    await db
      .update(appSessions)
      .set({ lastSeenAt: Date.now() })
      .where(eq(appSessions.id, session.id));
  }

  return { ok: true, subscriberId: session.subscriberId, status };
}

// Single-session-per-subscriber, same idea as the website's device lock:
// a fresh login replaces (not adds to) any existing session, so a
// subscription can't be used on two machines/app-installs at once.
// Just "which subscriber owns this session token" - no subscription check.
export async function getSessionSubscriberId(sessionToken: string): Promise<number | null> {
  const [session] = await db.select().from(appSessions).where(eq(appSessions.sessionToken, sessionToken));
  return session ? session.subscriberId : null;
}

// Is this subscriber already signed in on a DIFFERENT device? Signing in again
// on the same device (reinstall, restart) never counts.
export async function otherDeviceSignedIn(subscriberId: number, deviceId: string): Promise<boolean> {
  const rows = await db.select().from(appSessions).where(eq(appSessions.subscriberId, subscriberId));
  return rows.some((r) => r.deviceId !== deviceId);
}

export async function startAppSession(subscriberId: number, deviceId: string): Promise<string> {
  const [previous] = await db.select().from(appSessions).where(eq(appSessions.subscriberId, subscriberId));
  await db.delete(appSessions).where(eq(appSessions.subscriberId, subscriberId));

  const sessionToken = generateSessionToken();
  const [inserted] = await db
    .insert(appSessions)
    .values({
      subscriberId,
      sessionToken,
      deviceId,
      lastSeenAt: Date.now(),
      createdAt: Date.now(),
    })
    .returning({ id: appSessions.id });
  // Two sign-ins at the very same moment could both insert a row. Keep only
  // the newest one so two devices can never hold a session in parallel.
  await db.delete(appSessions).where(and(eq(appSessions.subscriberId, subscriberId), lt(appSessions.id, inserted.id)));
  await logSessionStart(subscriberId, deviceId);
  // Tell the previously signed-in app (if any) it has been replaced.
  if (previous) await notifyAccessChanged(subscriberId, "signed_in_elsewhere");
  return sessionToken;
}
