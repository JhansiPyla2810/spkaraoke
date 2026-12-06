import { NextRequest, NextResponse } from "next/server";
import { getDriveConnectionStatus } from "@/lib/googleAuth";
import { sendAlertEmail } from "@/lib/alertEmail";

const SITE = "https://spkaraoke.vercel.app";

// Daily check that the Google Drive connection still works. If it doesn't,
// email the admins so they hear before customers do.
// ?test=1 sends a test email regardless (still requires the cron secret).
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const test = request.nextUrl.searchParams.get("test") === "1";
  let status: string;
  try {
    status = await getDriveConnectionStatus();
  } catch (e) {
    status = "error";
    console.error("[drive-health] check failed:", e instanceof Error ? e.message : e);
  }

  if (status === "ok" && !test) return NextResponse.json({ status });

  const subject = test
    ? "Test alert — Satya Pyla Karaoke"
    : "⚠ Google Drive is disconnected — Satya Pyla Karaoke";
  const text = test
    ? `This is a test alert. Drive status right now: ${status}.`
    : `The Google Drive connection is ${status}. Customers can't load videos or download until it's fixed.\n\nReconnect here: ${SITE}/admin/events (sign in, then click "Reconnect").`;

  let emailed = false;
  try {
    emailed = await sendAlertEmail(subject, text);
  } catch (e) {
    console.error("[drive-health] email failed:", e instanceof Error ? e.message : e);
  }
  return NextResponse.json({ status, emailed });
}
