import { NextRequest, NextResponse } from "next/server";
import connectToDatabase from "@/lib/db";
import { getAdminFromRequest } from "@/lib/auth";
import { PushSubscription } from "@/lib/models/PushSubscription";
import { PushNotificationLog } from "@/lib/models/PushNotificationLog";
import { SiteSetting } from "@/lib/models/SiteSetting";
import {
  configureWebPush,
  getOrCreateVapidConfig,
  normalizeVapidSubject,
  sanitizeTargetUrl,
  webpush,
} from "@/lib/webPush";

export const dynamic = "force-dynamic";

const unauthorized = () =>
  NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });

export async function GET(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) return unauthorized();

    await connectToDatabase();
    const vapid = await getOrCreateVapidConfig();

    const [subscribers, logs] = await Promise.all([
      PushSubscription.find().sort({ updatedAt: -1 }).lean(),
      PushNotificationLog.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);

    const activeSubscribers = subscribers.filter((s) => s.isActive);
    const stats = {
      total: subscribers.length,
      active: activeSubscribers.length,
      inactive: subscribers.length - activeSubscribers.length,
      desktop: activeSubscribers.filter((s) => s.deviceType === "Desktop").length,
      mobile: activeSubscribers.filter((s) => s.deviceType === "Mobile").length,
      tablet: activeSubscribers.filter((s) => s.deviceType === "Tablet").length,
      browser: activeSubscribers.filter((s) => !s.isStandalone).length,
      pwa: activeSubscribers.filter((s) => s.isStandalone).length,
      notificationsSent: logs.filter((l) => !l.isTest).length,
      totalDelivered: logs.reduce((acc, l) => acc + (l.sentCount || 0), 0),
    };

    return NextResponse.json({
      success: true,
      stats,
      subscribers,
      logs,
      vapid: {
        publicKey: vapid.publicKey,
        subject: vapid.subject,
        source: vapid.source,
        configured: Boolean(vapid.publicKey && vapid.privateKey),
      },
    });
  } catch (error) {
    console.error("Admin push GET error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to load push data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) return unauthorized();

    const body = await req.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const messageBody = typeof body?.body === "string" ? body.body.trim() : "";
    const url = sanitizeTargetUrl(body?.url);
    const rawImage = typeof body?.image === "string" ? body.image.trim() : "";
    const image = rawImage ? sanitizeTargetUrl(rawImage) : "";
    const targetSubscriberId = typeof body?.subscriberId === "string" ? body.subscriberId.trim() : "";

    if (!title) {
      return NextResponse.json({ success: false, message: "Notification title is required." }, { status: 400 });
    }
    if (!messageBody) {
      return NextResponse.json({ success: false, message: "Notification message is required." }, { status: 400 });
    }

    await connectToDatabase();
    await configureWebPush();

    const filter: Record<string, unknown> = targetSubscriberId
      ? { _id: targetSubscriberId }
      : { isActive: true };

    const targets = await PushSubscription.find(filter);

    if (targets.length === 0) {
      return NextResponse.json(
        { success: false, message: targetSubscriberId ? "Subscriber not found." : "No active push subscribers yet." },
        { status: 400 }
      );
    }

    const payload = JSON.stringify({
      title: title.slice(0, 120),
      body: messageBody.slice(0, 300),
      url,
      image: image || undefined,
      icon: "/icons/icon-192x192.png",
      badge: "/icons/badge-96x96.png",
      tag: targetSubscriberId ? `riwaj-test-${Date.now()}` : `riwaj-broadcast-${Date.now()}`,
      timestamp: Date.now(),
    });

    let sentCount = 0;
    let failedCount = 0;
    let removedCount = 0;
    const errorDetails: string[] = [];

    const BATCH_SIZE = 20;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const batch = targets.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (sub) => {
          try {
            await webpush.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: {
                  p256dh: sub.keys.p256dh,
                  auth: sub.keys.auth,
                },
              },
              payload,
              {
                TTL: 86400, // 24h retry if user device is offline
                urgency: "normal",
              }
            );
            sentCount += 1;
            sub.lastSuccessAt = new Date();
            sub.lastError = "";
            sub.isActive = true;
            await sub.save();
          } catch (err: unknown) {
            const pushErr = err as { statusCode?: number; message?: string; body?: string };
            const status = pushErr?.statusCode;
            const errMsg = pushErr?.body?.trim() || pushErr?.message || `HTTP ${status || "error"}`;

            if (status === 404 || status === 410) {
              // Subscription expired or revoked by browser
              removedCount += 1;
              await PushSubscription.deleteOne({ _id: sub._id });
            } else {
              failedCount += 1;
              sub.lastError = errMsg.slice(0, 200);
              await sub.save().catch(() => {});
              if (errorDetails.length < 5) {
                errorDetails.push(`${sub.browser}/${sub.deviceType}: ${errMsg.slice(0, 140)}`);
              }
            }
          }
        })
      );
    }

    const log = await PushNotificationLog.create({
      title: title.slice(0, 120),
      body: messageBody.slice(0, 300),
      url,
      image,
      isTest: Boolean(targetSubscriberId),
      totalTargets: targets.length,
      sentCount,
      failedCount,
      removedCount,
      sentByAdminName: admin.name || "Admin",
      errorDetails,
    });

    return NextResponse.json({
      success: true,
      message: targetSubscriberId
        ? sentCount > 0
          ? "Test notification delivered!"
          : removedCount > 0
          ? "Subscription was expired and has been removed."
          : "Test notification failed to deliver."
        : `Broadcast complete: ${sentCount} sent, ${failedCount} failed${removedCount > 0 ? `, ${removedCount} expired removed` : ""}.`,
      summary: {
        totalTargets: targets.length,
        sentCount,
        failedCount,
        removedCount,
        errors: errorDetails,
      },
      log,
    });
  } catch (error) {
    console.error("Admin push POST error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to send notification" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) return unauthorized();

    const body = await req.json();
    await connectToDatabase();

    if (body?.regenerateKeys === true) {
      const regenerated = await getOrCreateVapidConfig({ forceRegenerate: true });
      return NextResponse.json({
        success: true,
        message: "New VAPID keys generated. Existing subscribers will need to re-subscribe.",
        vapid: {
          publicKey: regenerated.publicKey,
          subject: regenerated.subject,
          source: regenerated.source,
          configured: true,
        },
      });
    }

    const subject = normalizeVapidSubject(body?.subject);
    let settings = await SiteSetting.findOne();
    if (!settings) {
      settings = await SiteSetting.create({ vapidSubject: subject });
    } else {
      settings.vapidSubject = subject;
      await settings.save();
    }

    const current = await getOrCreateVapidConfig();
    return NextResponse.json({
      success: true,
      message: "Push notification contact email updated.",
      vapid: {
        publicKey: current.publicKey,
        subject,
        source: current.source,
        configured: true,
      },
    });
  } catch (error) {
    console.error("Admin push PUT error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to update push settings" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const admin = await getAdminFromRequest(req);
    if (!admin) return unauthorized();

    const { searchParams } = new URL(req.url);
    const subscriberId = searchParams.get("id");
    const logId = searchParams.get("logId");

    await connectToDatabase();

    if (subscriberId) {
      await PushSubscription.findByIdAndDelete(subscriberId);
      return NextResponse.json({ success: true, message: "Subscriber deleted." });
    }

    if (logId) {
      await PushNotificationLog.findByIdAndDelete(logId);
      return NextResponse.json({ success: true, message: "Notification log deleted." });
    }

    return NextResponse.json(
      { success: false, message: "Provide id or logId to delete." },
      { status: 400 }
    );
  } catch (error) {
    console.error("Admin push DELETE error:", error);
    return NextResponse.json(
      { success: false, message: (error as Error).message || "Failed to delete record" },
      { status: 500 }
    );
  }
}
