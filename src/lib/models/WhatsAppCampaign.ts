import mongoose, { Schema, Document, Model } from "mongoose";

/**
 * Normalized WhatsApp message campaign / broadcast record.
 * Stores the message body ONCE per send/broadcast and is referenced by
 * individual WhatsAppLog rows via `campaignId` (foreign key) to avoid
 * duplicating identical message text across thousands of customer records.
 */
export interface IWhatsAppCampaign extends Document {
  messageBody: string;
  messageType: "Custom" | "Booking-Confirmation" | "Payment-Reminder" | "Greeting" | "Event-Update" | "Vendor-Roster";
  templateCategory: "Utility" | "Marketing" | "Custom";
  channel: "Meta-Cloud-API" | "Twilio-API" | "PayPerWA-API" | "WhatsApp-Web-Direct";
  templateRef?: string; // Twilio Content SID (HX...), PayPerWA/Meta template name
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  sentByAdminName: string;
  sentAt: Date;
}

const WhatsAppCampaignSchema = new Schema<IWhatsAppCampaign>(
  {
    messageBody: {
      type: String,
      required: true,
    },
    messageType: {
      type: String,
      enum: [
        "Custom",
        "Booking-Confirmation",
        "Payment-Reminder",
        "Greeting",
        "Event-Update",
        "Vendor-Roster",
      ],
      default: "Custom",
      index: true,
    },
    templateCategory: {
      type: String,
      enum: ["Utility", "Marketing", "Custom"],
      default: "Custom",
      index: true,
    },
    channel: {
      type: String,
      enum: ["Meta-Cloud-API", "Twilio-API", "PayPerWA-API", "WhatsApp-Web-Direct"],
      default: "Twilio-API",
      index: true,
    },
    templateRef: {
      type: String,
      default: "",
    },
    recipientCount: {
      type: Number,
      default: 0,
    },
    sentCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    sentByAdminName: {
      type: String,
      default: "Admin",
    },
    sentAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const WhatsAppCampaign: Model<IWhatsAppCampaign> =
  mongoose.models.WhatsAppCampaign ||
  mongoose.model<IWhatsAppCampaign>("WhatsAppCampaign", WhatsAppCampaignSchema);
export default WhatsAppCampaign;
