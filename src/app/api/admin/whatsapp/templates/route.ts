import { NextRequest, NextResponse } from "next/server";
import { getAdminFromRequest } from "@/lib/auth";
import {
  fetchPayPerWaTemplates,
  fetchTwilioTemplates,
  type SyncedWhatsAppTemplate,
} from "@/lib/whatsappTemplates";

export type { SyncedWhatsAppTemplate };

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const provider = (searchParams.get("provider") || "twilio").toLowerCase();

    const result =
      provider === "payperwa" ? await fetchPayPerWaTemplates() : await fetchTwilioTemplates();

    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, templates: [], message: error.message || "Failed to fetch WhatsApp templates." },
      { status: 500 }
    );
  }
}
