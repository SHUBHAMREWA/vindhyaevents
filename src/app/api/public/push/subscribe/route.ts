import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { PushSubscription } from "@/lib/models/PushSubscription";
import { parseUserAgent } from "@/lib/webPush";

export const dynamic = "force-dynamic";

function isValidEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || !endpoint.trim()) return false;
  try {
    const url = new URL(endpoint.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const sub = body?.subscription || body;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const auth = sub?.keys?.auth;

    if (!isValidEndpoint(endpoint) || typeof p256dh !== "string" || !p256dh.trim() || typeof auth !== "string" || !auth.trim()) {
      return NextResponse.json(
        { success: false, message: "Invalid push subscription payload." },
        { status: 400 }
      );
    }

    const userAgent = req.headers.get("user-agent") || "";
    const { browser, deviceType } = parseUserAgent(userAgent);
    const isStandalone = Boolean(body?.isStandalone);

    await connectToDatabase();

    const record = await PushSubscription.findOneAndUpdate(
      { endpoint: endpoint.trim() },
      {
        $set: {
          endpoint: endpoint.trim(),
          keys: {
            p256dh: p256dh.trim(),
            auth: auth.trim(),
          },
          userAgent,
          browser,
          deviceType,
          isStandalone,
          isActive: true,
          lastError: "",
        },
      },
      { upsert: true, new: true }
    );

    return NextResponse.json({
      success: true,
      message: "Subscribed to push notifications!",
      subscriptionId: String(record._id),
    });
  } catch (error) {
    console.error("Push subscribe error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to save subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";

    if (!endpoint) {
      return NextResponse.json(
        { success: false, message: "Endpoint is required." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    await PushSubscription.findOneAndUpdate(
      { endpoint },
      { $set: { isActive: false } }
    );

    return NextResponse.json({
      success: true,
      message: "Unsubscribed from push notifications.",
    });
  } catch (error) {
    console.error("Push unsubscribe error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to unsubscribe" },
      { status: 500 }
    );
  }
}
