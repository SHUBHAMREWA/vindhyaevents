import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectToDatabase from "@/lib/db";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import { WhatsAppCampaign } from "@/lib/models/WhatsAppCampaign";
import { Customer } from "@/lib/models/Customer";
import { getAdminFromRequest } from "@/lib/auth";
import {
  sendMetaWhatsAppMessage,
  sendTwilioWhatsAppMessage,
  sendPayPerWaMessage,
  generateDirectWhatsAppUrl,
  normalizePhoneNumber,
  stripTrailingJi,
} from "@/lib/whatsapp";
import {
  countTemplatePlaceholders,
  fetchPayPerWaTemplates,
  fetchTwilioTemplates,
  type SyncedWhatsAppTemplate,
} from "@/lib/whatsappTemplates";

function resolveLogMessage(log: any): string {
  if (log?.messageText && String(log.messageText).trim()) {
    return String(log.messageText);
  }
  const body = log?.campaignId?.messageBody || "";
  if (!body) {
    const ref = log?.campaignId?.templateRef;
    return ref ? `[Template: ${ref}]` : "";
  }
  const cleanName = stripTrailingJi(log.recipientName || "Customer") || (log.recipientName || "Customer");
  return String(body)
    .replace(/\{\{name\}\}/gi, cleanName)
    .replace(/\{\{1\}\}/g, cleanName)
    .replace(/\{\{phone\}\}/gi, log.recipientPhone || "");
}

function buildShortPreview(text: string): string {
  const flat = String(text || "").replace(/\s+/g, " ").trim();
  if (!flat) return "";
  return flat.length > 90 ? `${flat.slice(0, 87)}...` : flat;
}

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const { searchParams } = new URL(req.url);

    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status");
    const channel = searchParams.get("channel");
    const messageType = searchParams.get("messageType");
    const templateCategory = searchParams.get("templateCategory");
    const customerId = searchParams.get("customerId")?.trim() || "";
    const phone = searchParams.get("phone")?.trim() || "";

    const query: any = {};

    // Per-customer history filter (matches foreign key customerId OR last 10 digits of phone)
    if (customerId || phone) {
      const orClauses: any[] = [];
      if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
        orClauses.push({ customerId: new mongoose.Types.ObjectId(customerId) });
      }
      const digits = phone.replace(/\D/g, "");
      if (digits.length >= 10) {
        const last10 = digits.slice(-10);
        orClauses.push({ recipientPhone: { $regex: `${last10}$` } });
      }
      if (orClauses.length > 0) {
        query.$or = orClauses;
      }
    } else if (search) {
      query.$or = [
        { recipientName: { $regex: search, $options: "i" } },
        { recipientPhone: { $regex: search, $options: "i" } },
        { messageText: { $regex: search, $options: "i" } },
        { sentByAdminName: { $regex: search, $options: "i" } },
      ];
    }

    if (status && status !== "all") query.status = status;
    if (channel && channel !== "all") query.channel = channel;
    if (messageType && messageType !== "all") query.messageType = messageType;
    if (templateCategory && templateCategory !== "all") query.templateCategory = templateCategory;

    const rawLogs = await WhatsAppLog.find(query)
      .populate("campaignId", "messageBody messageType templateCategory channel templateRef sentByAdminName sentAt")
      .sort({ sentAt: -1 })
      .limit(200)
      .lean();

    // Hydrate messageText from linked WhatsAppCampaign (FK) so UI receives full text seamlessly
    const logs = rawLogs.map((log: any) => ({
      ...log,
      messageText: resolveLogMessage(log),
      templateRef: log?.campaignId?.templateRef || "",
      campaignId: log?.campaignId?._id ? String(log.campaignId._id) : undefined,
    }));

    return NextResponse.json({ success: true, logs });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const body = await req.json();

    const {
      recipients, // Array of { phone: string, name?: string, customerId?: string, bookingId?: string }
      messageText,
      channel = "Meta-Cloud-API", // "Meta-Cloud-API" | "Twilio-API" | "PayPerWA-API" | "WhatsApp-Web-Direct"
      messageType = "Custom",
      templateCategory = "Custom", // "Utility" | "Marketing" | "Custom"
      templateName,
      twilioContentSid,
      payPerWaTemplateName,
    } = body;

    if (!Array.isArray(recipients) || recipients.length === 0) {
      return NextResponse.json(
        { success: false, message: "At least one recipient is required." },
        { status: 400 }
      );
    }

    const templateRef =
      channel === "Twilio-API"
        ? (twilioContentSid || "").trim()
        : channel === "PayPerWA-API"
        ? (payPerWaTemplateName || templateName || "").trim()
        : (templateName || "").trim();

    if (!messageText?.trim() && !templateRef) {
      return NextResponse.json(
        { success: false, message: "Message content or template is required." },
        { status: 400 }
      );
    }

    const adminName = admin.name || admin.email || "Admin";
    const now = new Date();

    // Verify approved template directly from provider (PayPerWA / Twilio) when a template is selected
    let approvedTemplate: SyncedWhatsAppTemplate | null = null;
    if (templateRef && channel === "PayPerWA-API") {
      const tplRes = await fetchPayPerWaTemplates();
      if (!tplRes.success) {
        return NextResponse.json(
          {
            success: false,
            message: `Could not verify template "${templateRef}" on PayPerWA: ${tplRes.message || "API error"}`,
          },
          { status: 400 }
        );
      }
      const match = tplRes.templates.find(
        (t) => t.name.trim().toLowerCase() === templateRef.toLowerCase()
      );
      if (!match) {
        return NextResponse.json(
          {
            success: false,
            message: `Template "${templateRef}" was not found in your PayPerWA account. Sync templates and select an approved template.`,
          },
          { status: 400 }
        );
      }
      if (match.approvalStatus !== "approved") {
        return NextResponse.json(
          {
            success: false,
            message: `Template "${match.name}" is NOT approved on PayPerWA (current status: ${match.approvalStatus}). Only approved templates can be sent.`,
          },
          { status: 400 }
        );
      }
      approvedTemplate = match;
    } else if (templateRef && channel === "Twilio-API") {
      const tplRes = await fetchTwilioTemplates();
      if (!tplRes.success) {
        return NextResponse.json(
          {
            success: false,
            message: `Could not verify template "${templateRef}" on Twilio: ${tplRes.message || "API error"}`,
          },
          { status: 400 }
        );
      }
      const match = tplRes.templates.find(
        (t) =>
          t.sid.trim().toLowerCase() === templateRef.toLowerCase() ||
          t.name.trim().toLowerCase() === templateRef.toLowerCase()
      );
      if (!match) {
        return NextResponse.json(
          {
            success: false,
            message: `Template "${templateRef}" was not found in your Twilio account. Sync templates and select an approved template.`,
          },
          { status: 400 }
        );
      }
      if (match.approvalStatus !== "approved") {
        return NextResponse.json(
          {
            success: false,
            message: `Template "${match.name}" is NOT approved on Twilio (current status: ${match.approvalStatus}). Only approved templates can be sent.`,
          },
          { status: 400 }
        );
      }
      approvedTemplate = match;
    }

    // Always store & send the EXACT approved template body and category from the provider
    const effectiveCategory =
      approvedTemplate && (approvedTemplate.category === "Utility" || approvedTemplate.category === "Marketing")
        ? approvedTemplate.category
        : templateCategory;
    const effectiveTemplateRef = approvedTemplate
      ? channel === "Twilio-API"
        ? approvedTemplate.sid
        : approvedTemplate.name
      : templateRef;
    const effectiveBodySource = approvedTemplate?.body?.trim()
      ? approvedTemplate.body.trim()
      : (messageText || "").trim();
    const expectedPlaceholderCount = approvedTemplate
      ? countTemplatePlaceholders(approvedTemplate.body)
      : /\{\{\s*(name|1)\s*\}\}/i.test(effectiveBodySource)
      ? 1
      : 0;

    const storedCampaignBody =
      effectiveBodySource || `[Template: ${effectiveTemplateRef}]`;

    // 1. Store exact message body ONCE in WhatsAppCampaign (normalized foreign-key record)
    const campaign = await WhatsAppCampaign.create({
      messageBody: storedCampaignBody,
      messageType,
      templateCategory: effectiveCategory,
      channel,
      templateRef: effectiveTemplateRef,
      recipientCount: recipients.length,
      sentCount: 0,
      failedCount: 0,
      sentByAdminName: adminName,
      sentAt: now,
    });

    const results: any[] = [];

    for (const r of recipients) {
      const cleanPhone = normalizePhoneNumber(r.phone);
      const recipientName = r.name || "Customer";
      const templateRecipientName = stripTrailingJi(recipientName) || recipientName;

      // Personalize exact approved/draft message (strip trailing "ji" to avoid double "ji ji")
      const personalizedText = effectiveBodySource
        .replace(/\{\{name\}\}/gi, templateRecipientName)
        .replace(/\{\{\s*1\s*\}\}/g, templateRecipientName)
        .replace(/\{\{phone\}\}/gi, cleanPhone);

      const preview = buildShortPreview(personalizedText || storedCampaignBody);

      // Resolve customerId if not provided (match by last 10 digits)
      let linkedCustomerId: mongoose.Types.ObjectId | undefined =
        r.customerId && mongoose.Types.ObjectId.isValid(r.customerId)
          ? new mongoose.Types.ObjectId(r.customerId)
          : undefined;

      if (!linkedCustomerId && cleanPhone.length >= 10) {
        const last10 = cleanPhone.slice(-10);
        const foundCustomer: any = await Customer.findOne(
          {
            $or: [
              { phone: { $regex: `${last10}$` } },
              { whatsappNumber: { $regex: `${last10}$` } },
            ],
          },
          { _id: 1 }
        ).lean();
        if (foundCustomer?._id) {
          linkedCustomerId = foundCustomer._id;
        }
      }

      let apiSuccess = false;
      let messageId = "";
      let errorReason = "";
      let directUrl = "";

      if (channel === "WhatsApp-Web-Direct") {
        directUrl = generateDirectWhatsAppUrl(cleanPhone, personalizedText);
        apiSuccess = true;
      } else if (channel === "Twilio-API") {
        const apiRes = await sendTwilioWhatsAppMessage({
          to: cleanPhone,
          messageText: personalizedText,
          contentSid: effectiveTemplateRef || undefined,
          contentVariables:
            effectiveTemplateRef && expectedPlaceholderCount > 0
              ? { "1": templateRecipientName }
              : undefined,
        });
        apiSuccess = apiRes.success;
        messageId = apiRes.messageId || "";
        errorReason = apiRes.error || "";
      } else if (channel === "PayPerWA-API") {
        const apiRes = await sendPayPerWaMessage({
          to: cleanPhone,
          messageText: personalizedText,
          templateName: effectiveTemplateRef || undefined,
          templateLanguage: approvedTemplate?.language || undefined,
          templateParameters:
            effectiveTemplateRef && expectedPlaceholderCount > 0
              ? [templateRecipientName]
              : undefined,
        });
        apiSuccess = apiRes.success;
        messageId = apiRes.messageId || "";
        errorReason = apiRes.error || "";
      } else {
        const apiRes = await sendMetaWhatsAppMessage({
          to: cleanPhone,
          messageText: personalizedText,
          templateName: effectiveTemplateRef || undefined,
        });
        apiSuccess = apiRes.success;
        messageId = apiRes.messageId || "";
        errorReason = apiRes.error || "";
      }

      const status = apiSuccess ? "Sent" : "Failed";

      // 2. Create lightweight WhatsAppLog referencing campaignId (NO duplicated messageText!)
      const logEntry = await WhatsAppLog.create({
        recipientPhone: cleanPhone,
        recipientName,
        customerId: linkedCustomerId,
        bookingId: r.bookingId,
        campaignId: campaign._id,
        messageType,
        templateCategory: effectiveCategory,
        channel,
        messageText: "",
        status,
        metaMessageId: messageId,
        errorReason,
        sentByAdminName: adminName,
        sentAt: now,
      });

      // 3. Update Customer's cached last-message summary for instant O(1) display in CRM
      if (linkedCustomerId) {
        await Customer.updateOne(
          { _id: linkedCustomerId },
          {
            $set: {
              lastMessageAt: now,
              lastMessageCampaignId: campaign._id,
              lastMessagePreview: preview,
              lastMessageChannel: channel,
              lastMessageCategory: effectiveCategory,
              lastMessageStatus: status,
            },
            $inc: { totalMessagesSent: 1 },
          }
        );
      }

      results.push({
        phone: cleanPhone,
        name: recipientName,
        success: apiSuccess,
        channel,
        messageId: messageId || undefined,
        error: errorReason || undefined,
        directUrl: directUrl || undefined,
        logId: logEntry._id,
        campaignId: campaign._id,
      });
    }

    const totalSent = results.filter((r) => r.success).length;
    const totalFailed = results.length - totalSent;

    await WhatsAppCampaign.updateOne(
      { _id: campaign._id },
      { $set: { sentCount: totalSent, failedCount: totalFailed } }
    );

    return NextResponse.json({
      success: true,
      campaignId: campaign._id,
      totalSent,
      totalFailed,
      results,
      message: `Processed ${recipients.length} messages (${totalSent} successful, ${totalFailed} failed).`,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
