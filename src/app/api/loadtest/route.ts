// TEMPORARY load-test helper. Inert (404) unless LOADTEST_SECRET is set in the
// environment AND the request carries it. Creates/removes fake "loadtest-N"
// subscribers with sessions so the app's API can be load tested. Delete this
// file (and the env var) after testing.
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { inArray, like } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSessions, devices, offlineDownloads, recordingEvents, subscribers, subscriptions } from "@/lib/schema";
import { generateSessionToken } from "@/lib/appAuth";

const PREFIX = "loadtest-";
const DOMAIN = "@loadtest.invalid";

function authorised(request: NextRequest): boolean {
  const secret = process.env.LOADTEST_SECRET;
  if (!secret) return false;
  const given = request.headers.get("x-loadtest-key") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function testSubscriberIds(): Promise<number[]> {
  const rows = await db.select({ id: subscribers.id }).from(subscribers).where(like(subscribers.email, `${PREFIX}%${DOMAIN}`));
  return rows.map((r) => r.id);
}

async function cleanup(): Promise<number> {
  const ids = await testSubscriberIds();
  if (ids.length === 0) return 0;
  await db.delete(offlineDownloads).where(inArray(offlineDownloads.subscriberId, ids));
  await db.delete(recordingEvents).where(inArray(recordingEvents.subscriberId, ids));
  await db.delete(devices).where(inArray(devices.subscriberId, ids));
  await db.delete(appSessions).where(inArray(appSessions.subscriberId, ids));
  await db.delete(subscriptions).where(inArray(subscriptions.subscriberId, ids));
  await db.delete(subscribers).where(inArray(subscribers.id, ids));
  return ids.length;
}

export async function POST(request: NextRequest) {
  if (!authorised(request)) return new NextResponse(null, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { action?: string; count?: number };

  if (body.action === "cleanup") {
    return NextResponse.json({ ok: true, removed: await cleanup() });
  }

  const count = Math.min(Math.max(Number(body.count) || 30, 1), 60);
  await cleanup();
  const now = Date.now();
  const out: { n: number; deviceId: string; sessionToken: string }[] = [];
  for (let n = 1; n <= count; n++) {
    const [sub] = await db
      .insert(subscribers)
      .values({ email: `${PREFIX}${n}${DOMAIN}`, name: `Load test ${n}`, createdAt: now })
      .returning({ id: subscribers.id });
    await db.insert(subscriptions).values({
      subscriberId: sub.id,
      plan: "monthly",
      startsAt: now - 60_000,
      expiresAt: now + 3 * 24 * 3600 * 1000,
      createdAt: now,
    });
    const sessionToken = generateSessionToken();
    const deviceId = `loadtest-device-${n}-${crypto.randomBytes(6).toString("hex")}`;
    await db.insert(appSessions).values({ subscriberId: sub.id, sessionToken, deviceId, lastSeenAt: now, createdAt: now });
    out.push({ n, deviceId, sessionToken });
  }
  return NextResponse.json({ ok: true, sessions: out });
}
