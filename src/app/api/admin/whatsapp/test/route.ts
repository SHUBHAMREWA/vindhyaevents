import { NextRequest, NextResponse } from "next/server";
import { getAdminFromRequest } from "@/lib/auth";
import {
  sendMetaWhatsAppMessage,
  sendTwilioWhatsAppMessage,
  sendPayPerWaMessage,
  normalizePhoneNumber,
} from "@/lib/whatsapp";

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { testPhone, provider = "meta" } = await req.json();

    if (!testPhone || normalizePhoneNumber(testPhone).length < 10) {
      return NextResponse.json(
        { success: false, message: "Please enter a valid 10-digit WhatsApp number to test." },
        { status: 400 }
      );
    }

    const isTwilio = provider === "twilio";
    const isPayPerWa = provider === "payperwa";
    const providerLabel = isTwilio
      ? "Twilio WhatsApp API"
      : isPayPerWa
      ? "PayPerWA API"
      : "Meta WhatsApp Cloud API";
    const testMessage = `Hello from RIWAJ Weddings & Events! 🎉\n\nYour ${providerLabel} credentials have been verified and connected successfully.\nTimestamp: ${new Date().toLocaleString("en-IN")}`;

    const result = isTwilio
      ? await sendTwilioWhatsAppMessage({
          to: testPhone,
          messageText: testMessage,
        })
      : isPayPerWa
      ? await sendPayPerWaMessage({
          to: testPhone,
          messageText: testMessage,
        })
      : await sendMetaWhatsAppMessage({
          to: testPhone,
          messageText: testMessage,
        });

    if (result.success) {
      return NextResponse.json({
        success: true,
        message: `Test message sent via ${providerLabel} to ${normalizePhoneNumber(testPhone)}! Message ID: ${result.messageId}`,
      });
    } else {
      return NextResponse.json({
        success: false,
        message: result.error || `Failed to send test message via ${providerLabel}.`,
      });
    }
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message || "Internal server error" },
      { status: 500 }
    );
  }
}
