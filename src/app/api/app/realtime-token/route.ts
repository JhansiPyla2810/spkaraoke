import { NextRequest, NextResponse } from "next/server";
import { getSessionSubscriberId } from "@/lib/appAuth";
import { createListenToken, isRealtimeConfigured } from "@/lib/realtime";

// Hands the desktop app a token to listen for "your access changed" signals.
// Needs only a valid app session (not an active subscription): a suspended
// subscriber must still be able to listen, to hear the moment they're resumed.
export async function GET(request: NextRequest) {
  const auth = request.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return NextResponse.json({ error: "missing_token" }, { status: 401 });

  if (!isRealtimeConfigured()) return NextResponse.json({ error: "realtime_not_configured" }, { status: 503 });

  const subscriberId = await getSessionSubscriberId(token);
  if (!subscriberId) return NextResponse.json({ error: "invalid_session" }, { status: 401 });

  const result = await createListenToken(subscriberId);
  if (!result) return NextResponse.json({ error: "realtime_not_configured" }, { status: 503 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
