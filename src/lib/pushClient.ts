export type PushPermissionState = "default" | "granted" | "denied" | "unsupported";

export const PUSH_DISMISSED_KEY = "riwaj_push_prompt_dismissed_at";
export const PUSH_USER_DISABLED_KEY = "riwaj_push_user_disabled";
export const PUSH_SYNCED_KEY = "riwaj_push_last_synced_at";
export const PUSH_STATE_EVENT = "riwaj_push_state_changed";
export const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function isUserManuallyDisabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(PUSH_USER_DISABLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setUserManuallyDisabled(disabled: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (disabled) {
      localStorage.setItem(PUSH_USER_DISABLED_KEY, "1");
    } else {
      localStorage.removeItem(PUSH_USER_DISABLED_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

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
  if (existing && existing.active) {
    // Trigger background update check if a newer sw.js exists (e.g. v7 -> v8)
    existing.update().catch(() => {});
    return existing;
  }
  const registered = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<ServiceWorkerRegistration>((_, reject) =>
      window.setTimeout(() => reject(new Error("Service worker activation timed out. Please refresh the page and try again.")), 12000)
    ),
  ]);
  return registered;
}

function keysMatch(a: Uint8Array, b: ArrayBuffer | null): boolean {
  if (!b) return false;
  const view = new Uint8Array(b);
  if (a.length !== view.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== view[i]) return false;
  }
  return true;
}

async function saveSubscriptionToServer(subscription: PushSubscription): Promise<void> {
  const subJson = subscription.toJSON();
  const saveRes = await fetch("/api/public/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription: subJson,
      isStandalone: isStandaloneMode(),
    }),
  });
  const saveData = await saveRes.json().catch(() => ({}));

  if (!saveRes.ok || !saveData?.success) {
    throw new Error(saveData?.message || "Failed to save notification subscription.");
  }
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
    const applicationServerKey = urlBase64ToUint8Array(keyData.publicKey);
    let subscription = await registration.pushManager.getSubscription();

    // If an old subscription exists with a different VAPID key, replace it cleanly
    if (subscription && subscription.options?.applicationServerKey) {
      if (!keysMatch(applicationServerKey, subscription.options.applicationServerKey)) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
    }

    if (!subscription) {
      try {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
      } catch (subErr) {
        // Retry once after clearing any stale subscription (handles InvalidStateError)
        const stale = await registration.pushManager.getSubscription().catch(() => null);
        if (stale) {
          await stale.unsubscribe().catch(() => {});
        }
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
        if (!subscription) throw subErr;
      }
    }

    await saveSubscriptionToServer(subscription);

    // Clear manual opt-out and dismiss flags because the user explicitly turned notifications ON
    setUserManuallyDisabled(false);
    try {
      localStorage.removeItem(PUSH_DISMISSED_KEY);
      sessionStorage.setItem(PUSH_SYNCED_KEY, String(Date.now()));
    } catch {
      // ignore
    }

    emitPushStateChanged();
    return {
      ok: true,
      permission: "granted",
      message: "Notifications turned ON! You'll receive updates even when the site is closed.",
    };
  } catch (err) {
    emitPushStateChanged();
    const rawMsg = (err as Error).message || "";
    const friendlyMsg = /push service error/i.test(rawMsg)
      ? "Browser push service rejected the subscription (check Brave Shields / Incognito / VPN or try regular Chrome)."
      : rawMsg || "Could not subscribe to notifications.";
    return {
      ok: false,
      permission,
      message: friendlyMsg,
    };
  }
}

/**
 * If the user ALREADY allowed notifications via browser settings / address bar
 * AND has NOT manually turned them off inside the website, silently ensure
 * pushManager is subscribed and saved in MongoDB.
 */
export async function syncGrantedPushSubscription(): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") return false;
  if (isUserManuallyDisabled()) return false;
  try {
    const lastSynced = Number(sessionStorage.getItem(PUSH_SYNCED_KEY) || "0");
    if (Date.now() - lastSynced < 60_000) {
      const existingSub = await getCurrentPushSubscription();
      if (existingSub) return true;
    }

    const res = await subscribeBrowserToPush();
    if (res.ok) {
      sessionStorage.setItem(PUSH_SYNCED_KEY, String(Date.now()));
    }
    return res.ok;
  } catch {
    return false;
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
    // Remember manual opt-out FIRST so no listener auto-resubscribes them
    setUserManuallyDisabled(true);
    try {
      sessionStorage.removeItem(PUSH_SYNCED_KEY);
    } catch {
      // ignore
    }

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
    return { ok: true, message: "Notifications turned OFF for this browser." };
  } catch (err) {
    emitPushStateChanged();
    return {
      ok: false,
      message: (err as Error).message || "Could not unsubscribe.",
    };
  }
}
