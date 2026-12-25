import { NextRequest, NextResponse } from "next/server";
import { getAdminFromRequest } from "@/lib/auth";
import connectToDatabase from "@/lib/db";
import { SiteSetting } from "@/lib/models/SiteSetting";

export interface SyncedWhatsAppTemplate {
  sid: string;
  name: string;
  language: string;
  category: "Utility" | "Marketing" | "Custom";
  approvalStatus: "approved" | "pending" | "rejected" | "unsubmitted" | string;
  rejectionReason?: string;
  body: string;
}

function extractTwilioBody(types: Record<string, any> | undefined): string {
  if (!types || typeof types !== "object") return "";
  if (types["twilio/text"]?.body) return String(types["twilio/text"].body);
  if (types["whatsapp/card"]?.body) return String(types["whatsapp/card"].body);
  if (types["twilio/quick-reply"]?.body) return String(types["twilio/quick-reply"].body);
  if (types["twilio/call-to-action"]?.body) return String(types["twilio/call-to-action"].body);

  for (const key of Object.keys(types)) {
    if (types[key]?.body) return String(types[key].body);
  }
  return "";
}

function extractPayPerWaBody(item: any): string {
  if (typeof item?.body === "string" && item.body.trim()) return item.body.trim();
  const components = Array.isArray(item?.components) ? item.components : [];
  const bodyComp = components.find(
    (c: any) => String(c?.type || "").toUpperCase() === "BODY"
  );
  if (bodyComp?.text) return String(bodyComp.text);
  return "";
}

function mapCategory(rawCategory: string | undefined): "Utility" | "Marketing" | "Custom" {
  const upper = String(rawCategory || "").trim().toUpperCase();
  if (upper === "UTILITY") return "Utility";
  if (upper === "MARKETING") return "Marketing";
  return "Custom";
}

function sortTemplates(templates: SyncedWhatsAppTemplate[]): SyncedWhatsAppTemplate[] {
  const order: Record<string, number> = { approved: 0, pending: 1, unsubmitted: 2, rejected: 3 };
  return [...templates].sort(
    (a, b) => (order[a.approvalStatus] ?? 9) - (order[b.approvalStatus] ?? 9)
  );
}

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const provider = (searchParams.get("provider") || "twilio").toLowerCase();

    await connectToDatabase();
    const settings: any = await SiteSetting.findOne().lean();

    // ── PAYPERWA VERIFIED TEMPLATES ──
    if (provider === "payperwa") {
      const apiKey = settings?.payPerWaApiKey?.trim() || "";
      const channelId = settings?.payPerWaChannelId?.trim() || "";
      const baseUrl = (settings?.payPerWaBaseUrl?.trim() || "https://payperwa.com/api/v1").replace(
        /\/+$/,
        ""
      );

      if (!apiKey) {
        return NextResponse.json({
          success: false,
          configured: false,
          templates: [],
          message: "PayPerWA API Key is not configured in API Config yet.",
        });
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      };
      if (channelId) {
        headers["X-Channel-Id"] = channelId;
      }

      const res = await fetch(`${baseUrl}/templates`, {
        method: "GET",
        headers,
        cache: "no-store",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.success === false) {
        return NextResponse.json(
          {
            success: false,
            configured: true,
            templates: [],
            message:
              data?.message ||
              data?.error?.message ||
              data?.error ||
              `PayPerWA Templates API error (status ${res.status})`,
          },
          { status: 200 }
        );
      }

      const rawList: any[] = Array.isArray(data?.data?.templates)
        ? data.data.templates
        : Array.isArray(data?.templates)
        ? data.templates
        : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data)
        ? data
        : [];

      const templates: SyncedWhatsAppTemplate[] = rawList.map((item) => {
        const status = String(item?.status || item?.approval_status || "unsubmitted").toLowerCase();
        const name = String(item?.name || item?.template_name || "Unnamed Template");
        return {
          sid: String(item?.id || name),
          name,
          language: String(item?.language || "en"),
          category: mapCategory(item?.category),
          approvalStatus: status,
          rejectionReason: item?.rejection_reason ? String(item.rejection_reason) : "",
          body: extractPayPerWaBody(item),
        };
      });

      return NextResponse.json({
        success: true,
        configured: true,
        templates: sortTemplates(templates),
      });
    }

    // ── TWILIO APPROVED TEMPLATES (Default) ──
    const accountSid = settings?.twilioAccountSid?.trim() || "";
    const authToken = settings?.twilioAuthToken?.trim() || "";

    if (!accountSid || !authToken) {
      return NextResponse.json({
        success: false,
        configured: false,
        templates: [],
        message: "Twilio Account SID and Auth Token are not configured in API Config yet.",
      });
    }

    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const res = await fetch("https://content.twilio.com/v1/ContentAndApprovals?PageSize=100", {
      method: "GET",
      headers: {
        Authorization: `Basic ${authHeader}`,
      },
      cache: "no-store",
    });

    const data = await res.json();

    if (!res.ok) {
      return NextResponse.json(
        {
          success: false,
          configured: true,
          templates: [],
          message: data?.message || `Twilio Content API error (status ${res.status})`,
        },
        { status: 200 }
      );
    }

    const rawContents: any[] = Array.isArray(data?.contents) ? data.contents : [];
    const templates: SyncedWhatsAppTemplate[] = rawContents.map((item) => {
      const approval = item?.approval_requests?.whatsapp || item?.approval_requests || {};
      const status = String(approval?.status || "unsubmitted").toLowerCase();
      const category = mapCategory(approval?.category);
      const body = extractTwilioBody(item?.types);

      return {
        sid: String(item?.sid || ""),
        name: String(item?.friendly_name || approval?.name || item?.sid || "Unnamed Template"),
        language: String(item?.language || "en"),
        category,
        approvalStatus: status,
        rejectionReason: approval?.rejection_reason ? String(approval.rejection_reason) : "",
        body,
      };
    });

    return NextResponse.json({
      success: true,
      configured: true,
      templates: sortTemplates(templates),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, templates: [], message: error.message || "Failed to fetch WhatsApp templates." },
      { status: 500 }
    );
  }
}
