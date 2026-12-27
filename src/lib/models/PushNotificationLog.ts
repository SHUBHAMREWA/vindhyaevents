import mongoose, { Schema, Document, Model } from "mongoose";

export interface IPushNotificationLog extends Document {
  title: string;
  body: string;
  url: string;
  image?: string;
  isTest?: boolean;
  totalTargets: number;
  sentCount: number;
  failedCount: number;
  removedCount: number;
  sentByAdminName: string;
  errorDetails: string[];
  createdAt: Date;
  updatedAt: Date;
}

const PushNotificationLogSchema = new Schema<IPushNotificationLog>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      default: "/",
      trim: true,
    },
    image: {
      type: String,
      default: "",
      trim: true,
    },
    isTest: {
      type: Boolean,
      default: false,
    },
    totalTargets: {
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
    removedCount: {
      type: Number,
      default: 0,
    },
    sentByAdminName: {
      type: String,
      default: "Admin",
    },
    errorDetails: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const PushNotificationLog: Model<IPushNotificationLog> =
  mongoose.models.PushNotificationLog ||
  mongoose.model<IPushNotificationLog>("PushNotificationLog", PushNotificationLogSchema);

export default PushNotificationLog;
