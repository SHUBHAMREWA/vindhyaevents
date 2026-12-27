import connectToDatabase from "./db";
import { SiteSetting } from "./models/SiteSetting";

export interface SendWhatsAppParams {
  to: string; // Recipient phone number
  messageText: string;
  templateName?: string;
  templateLanguage?: string;
}

export interface SendTwilioWhatsAppParams {
  to: string; // Recipient phone number
  messageText: string;
  contentSid?: string; // Optional Twilio Content Template SID (HX...)
  contentVariables?: Record<string, string>;
}

export interface SendPayPerWaParams {
  to: string; // Recipient phone number
  messageText: string;
  templateName?: string;
  templateLanguage?: string;
  templateParameters?: string[];
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  channel: "Meta-Cloud-API" | "Twilio-API" | "PayPerWA-API" | "WhatsApp-Web-Direct";
}

/**
 * Normalizes phone numbers for India / international format
 * E.g., '9893518332' -> '919893518332'
 */
export function normalizePhoneNumber(rawPhone: string): string {
  const digitsOnly = (rawPhone || "").replace(/[^0-9]/g, "");
  if (digitsOnly.length === 10) {
    return `91${digitsOnly}`;
  }
  return digitsOnly;
}

/**
 * Strips any trailing honorific "ji" (case-insensitive) from a recipient name
 * to avoid duplicate "ji ji" in WhatsApp greetings/templates.
 * E.g., 'Shubham Singh ji' -> 'Shubham Singh'
 */
export function stripTrailingJi(rawName: string): string {
  return (rawName || "")
    .trim()
    .replace(/\s+ji\.?$/i, "")
    .trim();
}

/**
 * Generates direct one-click WhatsApp link (Free, zero API tokens)
 */
export function generateDirectWhatsAppUrl(phone: string, message: string): string {
  const clean = normalizePhoneNumber(phone);
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

/**
 * Sends a message via Meta Official WhatsApp Business Cloud API.
 * If credentials are not configured, gracefully returns success: false with instructions.
 */
export async function sendMetaWhatsAppMessage({
  to,
  messageText,
  templateName,
  templateLanguage = "en_US",
}: SendWhatsAppParams): Promise<WhatsAppSendResult> {
  const cleanTo = normalizePhoneNumber(to);
  if (!cleanTo || cleanTo.length < 10) {
    return {
      success: false,
      channel: "Meta-Cloud-API",
      error: "Invalid phone number provided.",
    };
  }

  // 1. Fetch DB SiteSetting credentials FIRST (so admin dashboard overrides env variables)
  let phoneNumberId = "";
  let accessToken = "";

  try {
    await connectToDatabase();
    const settings: any = await SiteSetting.findOne().lean();
    if (settings?.whatsAppPhoneNumberId?.trim()) {
      phoneNumberId = settings.whatsAppPhoneNumberId.trim();
    }
    if (settings?.whatsAppAccessToken?.trim()) {
      accessToken = settings.whatsAppAccessToken.trim();
    }
  } catch (err) {
    console.error("Failed to fetch WhatsApp credentials from database:", err);
  }

  // 2. Fallback to env vars only if not set in DB
  if (!phoneNumberId) phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || "";
  if (!accessToken) accessToken = process.env.WHATSAPP_ACCESS_TOKEN || "";

  if (!phoneNumberId || !accessToken) {
    return {
      success: false,
      channel: "Meta-Cloud-API",
      error:
        "Meta WhatsApp Cloud API credentials (Phone Number ID / Access Token) are not configured. Please add them in the 'WhatsApp API Config' tab in your Admin Dashboard, or use 'Direct WhatsApp Web' instead.",
    };
  }

  try {
    const endpoint = `https://graph.facebook.com/v19.0/${phoneNumberId}/messages`;

    let payload: any = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: cleanTo,
    };

    if (templateName) {
      payload.type = "template";
      payload.template = {
        name: templateName,
        language: { code: templateLanguage },
      };
    } else {
      payload.type = "text";
      payload.text = { preview_url: false, body: messageText };
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok || data.error) {
      const errMsg = data.error?.message || `WhatsApp API error (status ${res.status})`;
      return {
        success: false,
        channel: "Meta-Cloud-API",
        error: errMsg,
      };
    }

    const messageId = data.messages?.[0]?.id || "";
    return {
      success: true,
      channel: "Meta-Cloud-API",
      messageId,
    };
  } catch (error: any) {
    return {
      success: false,
      channel: "Meta-Cloud-API",
      error: error.message || "Failed to contact Meta WhatsApp API",
    };
  }
}

/**
 * Formats a sender number into Twilio's `whatsapp:+<digits>` format.
 */
function formatTwilioWhatsAppAddress(rawNumber: string): string {
  const trimmed = (rawNumber || "").trim();
  if (!trimmed) return "";
  if (trimmed.toLowerCase().startsWith("whatsapp:")) {
    const numPart = trimmed.slice(9).trim();
    const normalized = normalizePhoneNumber(numPart);
    return normalized ? `whatsapp:+${normalized}` : "";
  }
  const normalized = normalizePhoneNumber(trimmed);
  return normalized ? `whatsapp:+${normalized}` : "";
}

/**
 * Sends a WhatsApp message via Twilio Programmable Messaging API.
 * Credentials are read directly from MongoDB SiteSetting (no .env required).
 */
export async function sendTwilioWhatsAppMessage({
  to,
  messageText,
  contentSid,
  contentVariables,
}: SendTwilioWhatsAppParams): Promise<WhatsAppSendResult> {
  const cleanTo = normalizePhoneNumber(to);
  if (!cleanTo || cleanTo.length < 10) {
    return {
      success: false,
      channel: "Twilio-API",
      error: "Invalid recipient phone number provided.",
    };
  }

  let accountSid = "";
  let authToken = "";
  let fromNumber = "";

  try {
    await connectToDatabase();
    const settings: any = await SiteSetting.findOne().lean();
    if (settings?.twilioAccountSid?.trim()) {
      accountSid = settings.twilioAccountSid.trim();
    }
    if (settings?.twilioAuthToken?.trim()) {
      authToken = settings.twilioAuthToken.trim();
    }
    if (settings?.twilioWhatsAppNumber?.trim()) {
      fromNumber = settings.twilioWhatsAppNumber.trim();
    }
  } catch (err) {
    console.error("Failed to fetch Twilio credentials from database:", err);
  }

  if (!accountSid || !authToken || !fromNumber) {
    return {
      success: false,
      channel: "Twilio-API",
      error:
        "Twilio WhatsApp API credentials (Account SID, Auth Token, or Twilio WhatsApp Number) are not configured. Please add them in the 'API Config' tab in your Admin Dashboard.",
    };
  }

  const formattedFrom = formatTwilioWhatsAppAddress(fromNumber);
  if (!formattedFrom) {
    return {
      success: false,
      channel: "Twilio-API",
      error: "Invalid Twilio WhatsApp sender number configured in database.",
    };
  }

  try {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`;
    const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

    const params = new URLSearchParams();
    params.append("To", `whatsapp:+${cleanTo}`);
    params.append("From", formattedFrom);

    if (contentSid && contentSid.trim()) {
      params.append("ContentSid", contentSid.trim());
      if (contentVariables && Object.keys(contentVariables).length > 0) {
        params.append("ContentVariables", JSON.stringify(contentVariables));
      }
    } else {
      params.append("Body", messageText);
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const data = await res.json();

    if (!res.ok || data.error_code || !data.sid) {
      const errMsg = data.message || `Twilio API error (status ${res.status})`;
      return {
        success: false,
        channel: "Twilio-API",
        error: errMsg,
      };
    }

    return {
      success: true,
      channel: "Twilio-API",
      messageId: data.sid,
    };
  } catch (error: any) {
    return {
      success: false,
      channel: "Twilio-API",
      error: error.message || "Failed to contact Twilio WhatsApp API",
    };
  }
}

/**
 * Sends a WhatsApp message via PayPerWA REST API.
 * Credentials are read directly from MongoDB SiteSetting (no .env required).
 */
export async function sendPayPerWaMessage({
  to,
  messageText,
  templateName,
  templateLanguage,
  templateParameters,
}: SendPayPerWaParams): Promise<WhatsAppSendResult> {
  const cleanTo = normalizePhoneNumber(to);
  if (!cleanTo || cleanTo.length < 10) {
    return {
      success: false,
      channel: "PayPerWA-API",
      error: "Invalid recipient phone number provided.",
    };
  }

  let apiKey = "";
  let channelId = "";
  let baseUrl = "https://payperwa.com/api/v1";

  try {
    await connectToDatabase();
    const settings: any = await SiteSetting.findOne().lean();
    if (settings?.payPerWaApiKey?.trim()) {
      apiKey = settings.payPerWaApiKey.trim();
    }
    if (settings?.payPerWaChannelId?.trim()) {
      channelId = settings.payPerWaChannelId.trim();
    }
    if (settings?.payPerWaBaseUrl?.trim()) {
      baseUrl = settings.payPerWaBaseUrl.trim().replace(/\/+$/, "");
    }
  } catch (err) {
    console.error("Failed to fetch PayPerWA credentials from database:", err);
  }

  if (!apiKey) {
    return {
      success: false,
      channel: "PayPerWA-API",
      error:
        "PayPerWA API Key is not configured. Please add it in the 'API Config' tab → PayPerWA API in your Admin Dashboard.",
    };
  }

  try {
    const endpoint = `${baseUrl}/messages/send`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    };
    if (channelId) {
      headers["X-Channel-Id"] = channelId;
    }

    // Match PayPerWA's exact REST API format:
    // - Use `variables` (NOT `parameters`) for {{1}}, {{2}}, ...
    // - Omit `language` unless explicitly provided so PayPerWA auto-uses the template's stored language.
    const payload: Record<string, any> = templateName?.trim()
      ? {
          to: cleanTo,
          template_name: templateName.trim(),
          ...(templateLanguage ? { language: templateLanguage } : {}),
          ...(templateParameters && templateParameters.length > 0
            ? { variables: templateParameters }
            : {}),
        }
      : {
          to: cleanTo,
          type: "text",
          text: messageText,
          message: messageText,
        };

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok || data?.success === false || data?.error) {
      const baseErr =
        data?.message || data?.error?.message || data?.error || `PayPerWA API error (status ${res.status})`;
      const detail =
        data?.details ||
        data?.error?.details ||
        data?.error?.error_data?.details ||
        data?.meta_error?.message ||
        data?.meta_error ||
        (data?.code ? `code ${data.code}` : "") ||
        (data?.error?.code ? `code ${data.error.code}` : "");
      const detailStr =
        typeof detail === "string"
          ? detail
          : detail && typeof detail === "object"
          ? JSON.stringify(detail)
          : "";
      const errMsg = detailStr && !String(baseErr).includes(detailStr)
        ? `${baseErr} (${detailStr})`
        : String(baseErr);

      return {
        success: false,
        channel: "PayPerWA-API",
        error: errMsg,
      };
    }

    const messageId =
      data?.message_id || data?.messageId || data?.id || data?.data?.message_id || data?.data?.id || "";

    return {
      success: true,
      channel: "PayPerWA-API",
      messageId: String(messageId),
    };
  } catch (error: any) {
    return {
      success: false,
      channel: "PayPerWA-API",
      error: error.message || "Failed to contact PayPerWA API",
    };
  }
}
