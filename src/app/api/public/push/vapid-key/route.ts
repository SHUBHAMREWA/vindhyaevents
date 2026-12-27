import { NextResponse } from "next/server";
import { getOrCreateVapidConfig } from "@/lib/webPush";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const config = await getOrCreateVapidConfig();
    return NextResponse.json({
      success: true,
      publicKey: config.publicKey,
    });
  } catch (error) {
    console.error("Error fetching VAPID public key:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to load push key" },
      { status: 500 }
    );
  }
}
