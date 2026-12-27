export type PushPermissionState = "default" | "granted" | "denied" | "unsupported";

export const PUSH_DISMISSED_KEY = "riwaj_push_prompt_dismissed_at";
export const PUSH_STATE_EVENT = "riwaj_push_state_changed";
export const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const matchStandalone = window.matchMedia?.("(display-mode: standalone)").matches;
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return Boolean(matchStandalone || iosStandalone);
}

export function getNotificationPermission(): PushPermissionState {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission as PushPermissionState;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function emitPushStateChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PUSH_STATE_EVENT));
  }
}

export function wasPromptRecentlyDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(PUSH_DISMISSED_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    return Date.now() - timestamp < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markPromptDismissed() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PUSH_DISMISSED_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
}

export async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) {
    await navigator.serviceWorker.ready;
    return existing;
  }
  const registered = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return registered;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeBrowserToPush(): Promise<{
  ok: boolean;
  permission: PushPermissionState;
  message: string;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      permission: "unsupported",
      message: "Your browser does not support push notifications. On iPhone/iPad, add the site to your Home Screen first.",
    };
  }

  let permission = Notification.permission as PushPermissionState;
  if (permission === "default") {
    permission = (await Notification.requestPermission()) as PushPermissionState;
  }

  if (permission === "denied") {
    emitPushStateChanged();
    return {
      ok: false,
      permission: "denied",
      message: "Notifications are blocked in your browser settings. Please allow notifications for this site to subscribe.",
    };
  }

  if (permission !== "granted") {
    emitPushStateChanged();
    return {
      ok: false,
      permission,
      message: "Notification permission was not granted.",
    };
  }

  try {
    const keyRes = await fetch("/api/public/push/vapid-key", { cache: "no-store" });
    const keyData = await keyRes.json();
    if (!keyRes.ok || !keyData?.publicKey) {
      throw new Error(keyData?.message || "Push notification key is unavailable right now.");
    }

    const registration = await ensurePushServiceWorker();
    let subscription = await registration.pushManager.getSubscription();

    const applicationServerKey = urlBase64ToUint8Array(keyData.publicKey);

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });
    }

    const subJson = subscription.toJSON();
    const saveRes = await fetch("/api/public/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscription: subJson,
        isStandalone: isStandaloneMode(),
      }),
    });
    const saveData = await saveRes.json();

    if (!saveRes.ok || !saveData?.success) {
      throw new Error(saveData?.message || "Failed to save notification subscription.");
    }

    try {
      localStorage.removeItem(PUSH_DISMISSED_KEY);
    } catch {
      // ignore
    }

    emitPushStateChanged();
    return {
      ok: true,
      permission: "granted",
      message: "Notifications enabled! You'll now receive updates from RIWAJ Events.",
    };
  } catch (err) {
    emitPushStateChanged();
    return {
      ok: false,
      permission,
      message: (err as Error).message || "Could not subscribe to notifications.",
    };
  }
}

export async function unsubscribeBrowserFromPush(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (!isPushSupported()) {
    return { ok: false, message: "Notifications are not supported in this browser." };
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = registration ? await registration.pushManager.getSubscription() : null;

    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe().catch(() => {});
      await fetch("/api/public/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }

    emitPushStateChanged();
    return { ok: true, message: "Notifications turned off for this browser." };
  } catch (err) {
    return {
      ok: false,
      message: (err as Error).message || "Could not unsubscribe.",
    };
  }
}
