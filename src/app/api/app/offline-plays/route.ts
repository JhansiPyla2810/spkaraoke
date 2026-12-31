import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSessions, offlineDownloads, subscribers } from "@/lib/schema";
import { decryptContentKeyAtRest } from "@/lib/offlineKeys";
import { ensureOverlapTable } from "@/lib/overlapTable";
import { sendAlertEmail } from "@/lib/alertEmail";
import { otherHolderAt } from "@/lib/sessionLog";

// A device reports the songs it played from offline downloads. Each play is
// proven with an HMAC made with that download's content key (only the device
// that holds the download knows it), so this needs no login - important,
// because the reporting device is often the one that was signed out.
//
// Overlap = a play that happened AFTER a different device took over the
// subscription's session. That means the same subscription was used on two
// devices at once (the other one was online, this one offline).
type Play = { downloadId: string; at: number; mac: string };

const EMAIL_COOLDOWN_MS = 6 * 60 * 60 * 1000;

// The device's plays log was deleted or edited. Proven with a download key
// like a play is. Always recorded and emailed (limited to one per 6 hours).
async function handleTamper(t: Play) {
  const row = (await db.select().from(offlineDownloads).where(eq(offlineDownloads.downloadId, String(t.downloadId))))[0];
  const at = Number(t.at);
  if (!row || !Number.isFinite(at) || Math.abs(Date.now() - at) > 10 * 60 * 1000) return NextResponse.json({ ok: true });
  try {
    const key = decryptContentKeyAtRest(row.encryptedContentKey, row.downloadId);
    const expected = crypto.createHmac("sha256", key).update(`spk-tamper|${row.downloadId}|${at}`).digest("hex");
    const given = String(t.mac || "");
    if (given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
      return NextResponse.json({ ok: true });
    }
  } catch {
    return NextResponse.json({ ok: true });
  }
  await ensureOverlapTable();
  const recent = await db.run(
    sql`SELECT id FROM offline_overlaps WHERE subscriber_id = ${row.subscriberId} AND kind = 'tamper' AND reported_at > ${Date.now() - EMAIL_COOLDOWN_MS} LIMIT 1`
  );
  if (recent.rows.length > 0) return NextResponse.json({ ok: true });
  await db.run(
    sql`INSERT INTO offline_overlaps (subscriber_id, device_id, other_device_id, play_count, first_play_at, last_play_at, reported_at, kind)
        VALUES (${row.subscriberId}, ${row.deviceId}, '', 0, ${Date.now()}, ${Date.now()}, ${Date.now()}, 'tamper')`
  );
  const [sub] = await db.select().from(subscribers).where(eq(subscribers.id, row.subscriberId));
  try {
    await sendAlertEmail(
      `Offline play log tampered: ${sub?.name || sub?.email || `subscriber ${row.subscriberId}`}`,
      [
        "A device's record of offline plays was deleted or edited. Playback was locked on that device until it reported this.",
        "",
        `Customer: ${sub?.name || "(no name)"} <${sub?.email ?? "unknown"}>`,
        `Device: ${row.deviceId}`,
        `Time: ${new Date().toUTCString()}`,
        "",
        "Someone may be hiding offline plays. Review: https://spkaraoke.vercel.app/admin/overlaps",
      ].join("\n")
    );
  } catch (e) {
    console.error("[offline-plays] tamper email failed:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ ok: true });
}

export async function POST(request: NextRequest) {
  let plays: Play[];
  let tamper: Play | undefined;
  try {
    ({ plays, tamper } = await request.json());
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (tamper) return handleTamper(tamper);
  if (!Array.isArray(plays) || plays.length === 0) return NextResponse.json({ ok: true });
  plays = plays.slice(0, 200);

  const ids = [...new Set(plays.map((p) => String(p.downloadId)))].slice(0, 100);
  const rows = await db.select().from(offlineDownloads).where(inArray(offlineDownloads.downloadId, ids));
  const byId = new Map(rows.map((r) => [r.downloadId, r]));

  // Verified plays grouped by (subscriber, device that holds the download).
  const groups = new Map<string, { subscriberId: number; deviceId: string; times: number[] }>();
  for (const p of plays) {
    const row = byId.get(String(p.downloadId));
    const at = Number(p.at);
    if (!row || !Number.isFinite(at) || at > Date.now() + 5 * 60 * 1000) continue;
    let ok = false;
    try {
      const key = decryptContentKeyAtRest(row.encryptedContentKey, row.downloadId);
      const expected = crypto.createHmac("sha256", key).update(`spk-play|${row.downloadId}|${at}`).digest("hex");
      const given = String(p.mac || "");
      ok = given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
    } catch {
      ok = false;
    }
    if (!ok) continue;
    const k = `${row.subscriberId}|${row.deviceId}`;
    const g = groups.get(k) ?? { subscriberId: row.subscriberId, deviceId: row.deviceId, times: [] };
    g.times.push(at);
    groups.set(k, g);
  }

  for (const g of groups.values()) {
    const [session] = await db.select().from(appSessions).where(eq(appSessions.subscriberId, g.subscriberId));
    // A play is an overlap if ANOTHER device held the session when it
    // happened. History first (still works if this device has signed in
    // again since); the current session is the fallback for sessions that
    // began before the history existed.
    const late: number[] = [];
    let otherDevice = "";
    for (const t of g.times) {
      const holder = await otherHolderAt(g.subscriberId, g.deviceId, t);
      if (holder) {
        late.push(t);
        otherDevice = holder;
      } else if (session && session.deviceId !== g.deviceId && t > session.createdAt) {
        late.push(t);
        otherDevice = session.deviceId;
      }
    }
    if (late.length === 0) continue;

    await ensureOverlapTable();
    // Same report arriving twice shouldn't create duplicate rows/emails.
    const dup = await db.run(
      sql`SELECT id, reported_at FROM offline_overlaps WHERE subscriber_id = ${g.subscriberId} AND device_id = ${g.deviceId} AND last_play_at >= ${Math.max(...late)}`
    );
    if (dup.rows.length > 0) continue;
    const recent = await db.run(
      sql`SELECT id FROM offline_overlaps WHERE subscriber_id = ${g.subscriberId} AND reported_at > ${Date.now() - EMAIL_COOLDOWN_MS} LIMIT 1`
    );
    await db.run(
      sql`INSERT INTO offline_overlaps (subscriber_id, device_id, other_device_id, play_count, first_play_at, last_play_at, reported_at)
          VALUES (${g.subscriberId}, ${g.deviceId}, ${otherDevice}, ${late.length}, ${Math.min(...late)}, ${Math.max(...late)}, ${Date.now()})`
    );

    if (recent.rows.length === 0) {
      const [sub] = await db.select().from(subscribers).where(eq(subscribers.id, g.subscriberId));
      try {
        await sendAlertEmail(
          `Possible shared use: ${sub?.name || sub?.email || `subscriber ${g.subscriberId}`}`,
          [
            "A device played downloaded songs offline while the same subscription was signed in on another device.",
            "",
            `Customer: ${sub?.name || "(no name)"} <${sub?.email ?? "unknown"}>`,
            `Offline device: ${g.deviceId}`,
            `Other device: ${otherDevice}`,
            `Songs played offline after the other device signed in: ${late.length}`,
            `First: ${new Date(Math.min(...late)).toUTCString()}`,
            `Last: ${new Date(Math.max(...late)).toUTCString()}`,
            "",
            "Review it and sign the customer out if needed: https://spkaraoke.vercel.app/admin/overlaps",
          ].join("\n")
        );
      } catch (e) {
        console.error("[offline-plays] email failed:", e instanceof Error ? e.message : e);
      }
    }
  }
  return NextResponse.json({ ok: true });
}
