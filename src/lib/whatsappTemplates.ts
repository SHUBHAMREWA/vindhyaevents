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
  headerType?: "image" | "video" | "document" | "text" | "";
  headerMediaUrl?: string;
  headerText?: string;
}

export interface FetchTemplatesResult {
  success: boolean;
  configured: boolean;
  templates: SyncedWhatsAppTemplate[];
  message?: string;
}

function extractTwilioMedia(types: Record<string, any> | undefined): {
  headerType?: "image" | "video" | "document" | "text" | "";
  headerMediaUrl?: string;
  headerText?: string;
} {
  if (!types || typeof types !== "object") return {};
  const mediaItem = types["twilio/media"]?.media;
  const cardMedia = types["whatsapp/card"]?.media;
  const list = Array.isArray(mediaItem) ? mediaItem : Array.isArray(cardMedia) ? cardMedia : [];
  const rawUrl = typeof list[0] === "string" ? list[0].trim() : "";

  let headerType: "image" | "video" | "document" | "text" | "" = "";
  if (rawUrl) {
    if (/\.(mp4|mov|webm|m4v)(\?|$)/i.test(rawUrl)) headerType = "video";
    else if (/\.(pdf|doc|docx)(\?|$)/i.test(rawUrl)) headerType = "document";
    else headerType = "image";
  }

  const headerText =
    typeof types["whatsapp/card"]?.title === "string"
      ? types["whatsapp/card"].title.trim()
      : "";

  return {
    headerType: headerType || (headerText ? "text" : ""),
    headerMediaUrl: rawUrl,
    headerText,
  };
}

function extractPayPerWaHeader(item: any): {
  headerType?: "image" | "video" | "document" | "text" | "";
  headerMediaUrl?: string;
  headerText?: string;
} {
  const components = Array.isArray(item?.components) ? item.components : [];
  const headerComp = components.find(
    (c: any) => String(c?.type || "").toUpperCase() === "HEADER"
  );
  if (!headerComp) return {};

  const format = String(headerComp?.format || "").toLowerCase();
  const handle =
    (Array.isArray(headerComp?.example?.header_handle) && headerComp.example.header_handle[0]) ||
    (Array.isArray(headerComp?.example?.header_url) && headerComp.example.header_url[0]) ||
    headerComp?.media_url ||
    headerComp?.url ||
    "";
  const url = typeof handle === "string" ? handle.trim() : "";

  if (format === "image" || format === "video" || format === "document") {
    return {
      headerType: format,
      headerMediaUrl: url.startsWith("http") ? url : "",
    };
  }
  if (format === "text" || headerComp?.text) {
    return {
      headerType: "text",
      headerText: String(headerComp.text || "").trim(),
    };
  }
  return {};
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

/**
 * Fetches templates directly from Twilio Content & Approvals API using DB credentials.
 */
export async function fetchTwilioTemplates(): Promise<FetchTemplatesResult> {
  await connectToDatabase();
  const settings: any = await SiteSetting.findOne().lean();

  const accountSid = settings?.twilioAccountSid?.trim() || "";
  const authToken = settings?.twilioAuthToken?.trim() || "";

  if (!accountSid || !authToken) {
    return {
      success: false,
      configured: false,
      templates: [],
      message: "Twilio Account SID and Auth Token are not configured in API Config yet.",
    };
  }

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const res = await fetch("https://content.twilio.com/v1/ContentAndApprovals?PageSize=100", {
    method: "GET",
    headers: { Authorization: `Basic ${authHeader}` },
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    return {
      success: false,
      configured: true,
      templates: [],
      message: data?.message || `Twilio Content API error (status ${res.status})`,
    };
  }

  const rawContents: any[] = Array.isArray(data?.contents) ? data.contents : [];
  const templates: SyncedWhatsAppTemplate[] = rawContents.map((item) => {
    const approval = item?.approval_requests?.whatsapp || item?.approval_requests || {};
    const status = String(approval?.status || "unsubmitted").toLowerCase();
    const media = extractTwilioMedia(item?.types);
    return {
      sid: String(item?.sid || ""),
      name: String(item?.friendly_name || approval?.name || item?.sid || "Unnamed Template"),
      language: String(item?.language || "en"),
      category: mapCategory(approval?.category),
      approvalStatus: status,
      rejectionReason: approval?.rejection_reason ? String(approval.rejection_reason) : "",
      body: extractTwilioBody(item?.types),
      ...media,
    };
  });

  return {
    success: true,
    configured: true,
    templates: sortTemplates(templates),
  };
}

/**
 * Fetches templates directly from PayPerWA REST API using DB credentials.
 */
export async function fetchPayPerWaTemplates(): Promise<FetchTemplatesResult> {
  await connectToDatabase();
  const settings: any = await SiteSetting.findOne().lean();

  const apiKey = settings?.payPerWaApiKey?.trim() || "";
  const channelId = settings?.payPerWaChannelId?.trim() || "";
  const baseUrl = (settings?.payPerWaBaseUrl?.trim() || "https://payperwa.com/api/v1").replace(
    /\/+$/,
    ""
  );

  if (!apiKey) {
    return {
      success: false,
      configured: false,
      templates: [],
      message: "PayPerWA API Key is not configured in API Config yet.",
    };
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
    return {
      success: false,
      configured: true,
      templates: [],
      message:
        data?.message ||
        data?.error?.message ||
        data?.error ||
        `PayPerWA Templates API error (status ${res.status})`,
    };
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
    const header = extractPayPerWaHeader(item);
    return {
      sid: String(item?.id || name),
      name,
      language: String(item?.language || "en"),
      category: mapCategory(item?.category),
      approvalStatus: status,
      rejectionReason: item?.rejection_reason ? String(item.rejection_reason) : "",
      body: extractPayPerWaBody(item),
      ...header,
    };
  });

  return {
    success: true,
    configured: true,
    templates: sortTemplates(templates),
  };
}

/**
 * Counts how many sequential positional placeholders ({{1}}, {{2}}, ...) a template body uses.
 */
export function countTemplatePlaceholders(body: string): number {
  const matches = String(body || "").match(/\{\{\s*\d+\s*\}\}/g) || [];
  const nums = matches
    .map((m) => parseInt(m.replace(/\D/g, ""), 10))
    .filter((n) => !isNaN(n) && n > 0);
  return nums.length > 0 ? Math.max(...nums) : 0;
}
