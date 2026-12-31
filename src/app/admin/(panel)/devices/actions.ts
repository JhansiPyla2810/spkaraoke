"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appSessions, devices } from "@/lib/schema";
import { notifyAccessChanged } from "@/lib/realtime";
import { isAuthed } from "@/lib/auth";
import { logSessionEnd } from "@/lib/sessionLog";

export async function deactivateDevice(formData: FormData) {
  if (!(await isAuthed())) return;
  const id = Number(formData.get("id"));
  const [dev] = await db.select().from(devices).where(eq(devices.id, id));
  if (!dev) return;
  await db.update(devices).set({ status: "deactivated" }).where(eq(devices.id, id));
  await db.delete(appSessions).where(eq(appSessions.deviceId, dev.deviceId));
  await logSessionEnd({ deviceId: dev.deviceId });
  await notifyAccessChanged(dev.subscriberId, "device_deactivated");
  revalidatePath("/admin/devices");
}

export async function reactivateDevice(formData: FormData) {
  if (!(await isAuthed())) return;
  const id = Number(formData.get("id"));
  const [dev] = await db.select().from(devices).where(eq(devices.id, id));
  if (!dev) return;
  await db.update(devices).set({ status: "active" }).where(eq(devices.id, id));
  await notifyAccessChanged(dev.subscriberId, "resumed");
  revalidatePath("/admin/devices");
}

// Signs the subscriber out of the app right now (they can sign in again).
export async function signOutSubscriber(formData: FormData) {
  if (!(await isAuthed())) return;
  const subscriberId = Number(formData.get("subscriberId"));
  if (!subscriberId) return;
  await db.delete(appSessions).where(eq(appSessions.subscriberId, subscriberId));
  await logSessionEnd({ subscriberId });
  await notifyAccessChanged(subscriberId, "signed_in_elsewhere");
  revalidatePath("/admin/devices");
}
