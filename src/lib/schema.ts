import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const songs = sqliteTable('songs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  movie: text('movie').notNull().default(''),
  hero: text('hero').notNull().default(''),
  language: text('language').notNull().default('Telugu'),
  createdAt: integer('created_at').notNull(),
});

export const events = sqliteTable('events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  driveFolderId: text('drive_folder_id').notNull(),
  // Set when "Lock down videos" last succeeded with zero failures. Cleared
  // whenever a new video is uploaded, so newly-added, still-unlocked
  // content can't slip out under an already-generated link's cover.
  lockedDownAt: integer('locked_down_at'),
  // When true, "Delete" is blocked for this event regardless of who's
  // logged in (there's only one shared admin password, so this protects
  // a folder itself rather than restricting a specific person).
  isProtected: integer('is_protected', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull(),
});

export const accessGrants = sqliteTable('access_grants', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  token: text('token').notNull().unique(),
  eventId: integer('event_id').notNull(),
  clientName: text('client_name').notNull(),
  clientEmail: text('client_email').notNull().default(''),
  startsAt: integer('starts_at').notNull().default(0),
  expiresAt: integer('expires_at').notNull(),
  revoked: integer('revoked', { mode: 'boolean' }).notNull().default(false),
  // Drive permission ID granting this client's email viewer access to the
  // event's folder. Cleared once that Drive-level access has been revoked
  // (on manual revoke, on expiry cleanup, or via the daily cron sweep).
  drivePermissionId: text('drive_permission_id'),
  // The one device + tab currently allowed to use this link. A different
  // device or a different tab on the same device can take over (with
  // confirmation), which replaces these — the previous holder then finds
  // its own identifiers no longer match and is locked out, no retry.
  activeDeviceId: text('active_device_id'),
  activeTabId: text('active_tab_id'),
  // 4-digit code the admin shares with the client out-of-band (alongside the
  // link). Required to claim or transfer the session, so having the link
  // alone isn't enough to take it over. Empty on older grants created
  // before this existed — those fall back to no PIN requirement.
  pin: text('pin').notNull().default(''),
  createdAt: integer('created_at').notNull(),
});

// One row per /watch/[token] page load, so we can tell if a single link is
// being viewed from many different devices/locations — a real signal that
// it's been forwarded beyond the one client it was generated for.
export const accessViews = sqliteTable('access_views', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  grantId: integer('grant_id').notNull(),
  ip: text('ip').notNull(),
  userAgent: text('user_agent').notNull(),
  viewedAt: integer('viewed_at').notNull(),
});

// Single row holding the admin's Google OAuth refresh token, so the app can
// call the Drive API on their behalf (e.g. to lock down video permissions)
// without asking them to re-authorize every time.
export const googleAuth = sqliteTable('google_auth', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  refreshToken: text('refresh_token').notNull(),
  createdAt: integer('created_at').notNull(),
});

// A person who has (or has had) a monthly/quarterly/annual subscription to
// the Windows app's full catalog - entirely separate from the one-off
// event-link clients above. Identity is their Google account's email,
// verified the same way the website's watch-page sign-in is.
export const subscribers = sqliteTable('subscribers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  name: text('name').notNull().default(''),
  createdAt: integer('created_at').notNull(),
});

// One row per purchase/renewal period. A subscriber can have several rows
// over time (renewals); "the current state" is whichever row is active and
// not yet expired - see subscriptionStatus() in lib/subscriptions.ts.
export const subscriptions = sqliteTable('subscriptions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  subscriberId: integer('subscriber_id').notNull(),
  plan: text('plan').notNull(), // 'monthly' | 'quarterly' | 'annual'
  startsAt: integer('starts_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
  // Admin can suspend a subscription without waiting for it to expire
  // (e.g. a payment dispute) - distinct from revoked, which is permanent.
  suspended: integer('suspended', { mode: 'boolean' }).notNull().default(false),
  revoked: integer('revoked', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('created_at').notNull(),
});

// One row per Windows-app device session for a subscriber - same
// single-session idea as the website's access grants, so a subscription
// can't be shared by logging into the app on many machines simultaneously.
export const appSessions = sqliteTable('app_sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  subscriberId: integer('subscriber_id').notNull(),
  // Opaque bearer token the Electron app stores locally and sends on every
  // request; this is what we actually authenticate against, not the email,
  // so a stolen DB row alone can't be replayed without this value too.
  sessionToken: text('session_token').notNull().unique(),
  deviceId: text('device_id').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
  createdAt: integer('created_at').notNull(),
});

// One row per app install that has registered a device key pair, for
// offline downloads. Content keys are only ever handed out wrapped to a
// row's public key, so a downloaded song copied to another machine can't
// be unlocked there. The private half never leaves the device.
export const devices = sqliteTable('devices', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  subscriberId: integer('subscriber_id').notNull(),
  // Same per-install ID the app already sends at login (app_sessions).
  deviceId: text('device_id').notNull().unique(),
  // Base64 DER (SPKI) X25519 public key.
  publicKey: text('public_key').notNull(),
  // 'active' | 'deactivated' - deactivated devices get no new keys or
  // license renewals.
  status: text('status').notNull().default('active'),
  registeredAt: integer('registered_at').notNull(),
  lastSeenAt: integer('last_seen_at').notNull(),
});

// One row per (device, video) offline download. Each download gets its own
// random content key - stored encrypted under OFFLINE_KEK, never in
// plaintext - so one leaked key exposes one person's copy, not the song for
// everyone. Chunks are encrypted on the fly from the live Drive file; there
// is no separately stored copy of the video.
export const offlineDownloads = sqliteTable('offline_downloads', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  downloadId: text('download_id').notNull().unique(),
  subscriberId: integer('subscriber_id').notNull(),
  deviceId: text('device_id').notNull(),
  // The catalog video (its Google Drive file ID).
  videoId: text('video_id').notNull(),
  // Drive's md5 of the source at download time - if the video in Drive is
  // replaced, chunk requests for the old download stop and a fresh
  // download picks up the new version.
  sourceMd5: text('source_md5').notNull(),
  size: integer('size').notNull(),
  chunkSize: integer('chunk_size').notNull(),
  chunkCount: integer('chunk_count').notNull(),
  encryptedContentKey: text('encrypted_content_key').notNull(),
  // 'active' | 'superseded' | 'revoked'
  status: text('status').notNull().default('active'),
  createdAt: integer('created_at').notNull(),
});

// Every time the desktop app notices a screen/audio recorder running while
// signed in (warn-only on the user's side; this is the admin-side record).
export const recordingEvents = sqliteTable('recording_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  subscriberId: integer('subscriber_id').notNull(),
  deviceId: text('device_id').notNull(),
  // Comma-separated names of what was detected, e.g. "OBS Studio, BlackHole".
  detected: text('detected').notNull(),
  detectedAt: integer('detected_at').notNull(),
});
