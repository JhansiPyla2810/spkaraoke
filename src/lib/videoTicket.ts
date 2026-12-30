import { createHmac, timingSafeEqual } from "node:crypto";

// A ticket lets the video Worker serve ONE file to ONE subscriber for a
// short time. The website only issues it after checking the subscription
// and that the file is in the catalog; the Worker only checks the signature
// and expiry, so it needs no database access.
// (VIDEO_TICKET_TTL_SEC only exists so expiry can be tested quickly.)
export const TICKET_TTL_SEC = Number(process.env.VIDEO_TICKET_TTL_SEC) || 30 * 60;

type TicketPayload = { f: string; s: number; e: number; pk?: string }; // file, subscriber, expiry (unix sec)

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function secret(): string {
  const s = process.env.WORKER_SECRET;
  if (!s) throw new Error("WORKER_SECRET env var is not set");
  return s;
}

// proofKey (optional, only when device binding is on): sealed into the ticket
// so the Worker - and only the Worker - can require the player to prove it
// holds the same key. A ticket URL copied to another PC then does nothing.
export function signVideoTicket(
  fileId: string,
  subscriberId: number,
  ttlSec = TICKET_TTL_SEC,
  proofKey?: Buffer
): { ticket: string; expiresAt: number } {
  const e = Math.floor(Date.now() / 1000) + ttlSec;
  const body: TicketPayload = { f: fileId, s: subscriberId, e };
  if (proofKey) {
    const nonce = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", sealKey(), nonce);
    c.setAAD(Buffer.from(`proof|${fileId}`, "utf8"));
    body.pk = Buffer.concat([nonce, c.update(proofKey), c.final(), c.getAuthTag()]).toString("base64");
  }
  const payload = b64url(Buffer.from(JSON.stringify(body)));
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

// ---- chunk tickets: the Worker encrypts one download chunk ----
// Carries the download's content key SEALED (AES-256-GCM under a key derived
// from WORKER_SECRET) so the app that holds the ticket can't read it; only
// the Worker can open it. Short-lived and good for exactly one chunk.
import { createCipheriv, hkdfSync, randomBytes } from "node:crypto";

export const CHUNK_TICKET_TTL_SEC = 10 * 60;

function sealKey(): Buffer {
  return Buffer.from(hkdfSync("sha256", Buffer.from(secret(), "utf8"), Buffer.alloc(0), "spk-chunk-ticket-seal-v1", 32));
}

export function signChunkTicket(p: {
  fileId: string; // Drive file
  start: number;
  end: number; // inclusive
  downloadId: string;
  chunkIndex: number;
  chunkCount: number;
  contentKey: Buffer;
}): { ticket: string; expiresAt: number } {
  const e = Math.floor(Date.now() / 1000) + CHUNK_TICKET_TTL_SEC;
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", sealKey(), nonce);
  c.setAAD(Buffer.from(`${p.downloadId}|${p.chunkIndex}`, "utf8"));
  const sealed = Buffer.concat([nonce, c.update(p.contentKey), c.final(), c.getAuthTag()]);
  const payload = b64url(
    Buffer.from(
      JSON.stringify({ t: "chunk", f: p.fileId, a: p.start, b: p.end, d: p.downloadId, i: p.chunkIndex, n: p.chunkCount, k: sealed.toString("base64"), e })
    )
  );
  const sig = b64url(createHmac("sha256", secret()).update(payload).digest());
  return { ticket: `${payload}.${sig}`, expiresAt: e * 1000 };
}
