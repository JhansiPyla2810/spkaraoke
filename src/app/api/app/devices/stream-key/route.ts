import { NextRequest, NextResponse } from "next/server";
import { requireAppDevice } from "@/lib/appDevice";
import { streamProofKey } from "@/lib/offlineKeys";
import { wrapContentKey } from "@/lib/keyWrap";

// Gives the app the key it signs video requests with, wrapped so that only
// the registered device's private key can open it. A thief holding just the
// login token gets an envelope they cannot unwrap.
export async function GET(request: NextRequest) {
  const device = await requireAppDevice(request);
  if (!device.ok) return device.response;
  const token = request.headers.get("authorization")!.slice(7);

  const wrapped = wrapContentKey(streamProofKey(token, device.deviceId), Buffer.from(device.devicePublicKey, "base64"), {
    deviceId: device.deviceId,
    assetId: "stream-proof",
    assetVersion: 1,
  });
  return NextResponse.json({ ok: true, wrapped }, { headers: { "cache-control": "no-store" } });
}
