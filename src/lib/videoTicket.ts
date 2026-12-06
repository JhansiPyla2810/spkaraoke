import { createHmac, timingSafeEqual } from "node:crypto";

// A ticket lets the video Worker serve ONE file to ONE subscriber for a
// short time. The website only issues it after checking the subscription
// and that the file is in the catalog; the Worker only checks the signature
// and expiry, so it needs no database access.
// (VIDEO_TICKET_TTL_SEC only exists so expiry can be tested quickly.)
export const TICKET_TTL_SEC = Number(process.env.VIDEO_TICKET_TTL_SEC) || 30 * 60;

type TicketPayload = { f: string; s: number; e: number }; // file, subscriber, expiry (unix sec)

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function secret(): string {
  const s = process.env.WORKER_SECRET;
  if (!s) throw new Error("WORKER_SECRET env var is not set");
  return s;
}

export function signVideoTicket(fileId: string, subscriberId: number, ttlSec = TICKET_TTL_SEC): { ticket: string; expiresAt: number } {
  const e = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = b64url(Buffer.from(JSON.stringify({ f: fileId, s: subscriberId, e } satisfies TicketPayload)));
  const sig = b64url(createHmac("sha256", secret()).update(payload).digest());
  return { ticket: `${payload}.${sig}`, expiresAt: e * 1000 };
}

// Same check the Worker performs - kept here so it can be tested locally.
export function verifyVideoTicket(ticket: string, fileId: string): TicketPayload | null {
  const [payload, sig] = ticket.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret()).update(payload).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as TicketPayload;
  if (data.f !== fileId || data.e * 1000 < Date.now()) return null;
  return data;
}
