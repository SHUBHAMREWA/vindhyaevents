import * as webpush from "web-push";
import connectToDatabase from "@/lib/db";
import { SiteSetting } from "@/lib/models/SiteSetting";

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
  source: "env" | "database" | "generated";
}

const DEFAULT_VAPID_SUBJECT = "mailto:riwajweddingplanner@gmail.com";

export function normalizeVapidSubject(input?: string): string {
  const trimmed = (input || "").trim();
  if (!trimmed) return DEFAULT_VAPID_SUBJECT;
  if (trimmed.startsWith("mailto:") || trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  if (trimmed.includes("@")) {
    return `mailto:${trimmed}`;
  }
  return DEFAULT_VAPID_SUBJECT;
}

export async function getOrCreateVapidConfig(options?: { forceRegenerate?: boolean }): Promise<VapidConfig> {
  const forceRegenerate = Boolean(options?.forceRegenerate);

  if (!forceRegenerate) {
    const envPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
    if (envPublic && envPrivate) {
      return {
        publicKey: envPublic,
        privateKey: envPrivate,
        subject: normalizeVapidSubject(process.env.VAPID_SUBJECT),
        source: "env",
      };
    }
  }

  await connectToDatabase();
  let settings = await SiteSetting.findOne();

  if (
    !forceRegenerate &&
    settings?.vapidPublicKey?.trim() &&
    settings?.vapidPrivateKey?.trim()
  ) {
    return {
      publicKey: settings.vapidPublicKey.trim(),
      privateKey: settings.vapidPrivateKey.trim(),
      subject: normalizeVapidSubject(settings.vapidSubject || settings.primaryEmail),
      source: "database",
    };
  }

  const generated = webpush.generateVAPIDKeys();
  const subject = normalizeVapidSubject(settings?.vapidSubject || settings?.primaryEmail);

  if (!settings) {
    settings = await SiteSetting.create({
      vapidPublicKey: generated.publicKey,
      vapidPrivateKey: generated.privateKey,
      vapidSubject: subject,
    });
  } else {
    settings.vapidPublicKey = generated.publicKey;
    settings.vapidPrivateKey = generated.privateKey;
    if (!settings.vapidSubject) settings.vapidSubject = subject;
    await settings.save();
  }

  return {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
    source: "generated",
  };
}

export async function configureWebPush(): Promise<VapidConfig> {
  const config = await getOrCreateVapidConfig();
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  return config;
}

export function parseUserAgent(uaRaw?: string): {
  browser: string;
  deviceType: "Mobile" | "Tablet" | "Desktop";
} {
  const ua = uaRaw || "";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/CriOS|Chrome\//i.test(ua)) browser = "Chrome";
  else if (/FxiOS|Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";

  let deviceType: "Mobile" | "Tablet" | "Desktop" = "Desktop";
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) {
    deviceType = "Tablet";
  } else if (/Mobile|iPhone|iPod|Android|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    deviceType = "Mobile";
  }

  return { browser, deviceType };
}

export function sanitizeTargetUrl(url?: string): string {
  const raw = (url || "").trim();
  if (!raw) return "/";
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fallback
  }
  return "/";
}

export { webpush };
