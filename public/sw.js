// RIWAJ (Vindhya Events) Progressive Web App Service Worker
const CACHE_NAME = "riwaj-pwa-v10";
const RUNTIME_CACHE = "riwaj-runtime-v10";

const PRECACHE_URLS = [
  "/",
  "/services",
  "/contact",
  "/gallery",
  "/about",
  "/blog",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
  "/icons/badge-96x96.png",
  "/icons/badge-72x72.png",
  "/icons/apple-touch-icon.png",
  "/riwaj-logo.png",
  "/riwaj-text-logo.png",
];

// Install: Cache essential shell & assets
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch((err) => console.warn("SW precache error:", err))
  );
});

// Activate: Prune stale caches and claim clients immediately
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== RUNTIME_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: Strategy depending on request type
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Bypass non-GET requests (e.g. form POST, APIs)
  if (request.method !== "GET") return;

  // Never intercept or cache auth, admin, or API routes (crucial for PWA admin login)
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/admin") ||
      url.pathname.startsWith("/login"))
  ) {
    return;
  }

  // 1. Navigation requests (HTML pages): Network-first with Cache fallback -> /offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return response;
        })
        .catch(async () => {
          const cachedResponse = await caches.match(request);
          if (cachedResponse) return cachedResponse;
          const offlineFallback = await caches.match("/offline");
          return offlineFallback || new Response("Offline", { status: 503 });
        })
    );
    return;
  }

  // 2. Static Assets (JS, CSS, Images, Fonts): Stale-While-Revalidate
  const isStaticAsset =
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname.startsWith("/icons/") ||
      url.pathname.match(/\.(png|jpg|jpeg|webp|svg|ico|woff2?)$/i));

  const isExternalImage =
    url.hostname.includes("images.unsplash.com") ||
    url.hostname.includes("res.cloudinary.com");

  if (isStaticAsset || isExternalImage) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        const fetchPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseClone = networkResponse.clone();
              caches.open(RUNTIME_CACHE).then((cache) => {
                cache.put(request, responseClone);
              });
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);

        return cachedResponse || fetchPromise;
      })
    );
    return;
  }

  // 3. All other requests: Network with fallback to cache
  event.respondWith(
    fetch(request).catch(() => caches.match(request))
  );
});

// Push Notifications with Rich Image, Fallback & Live In-App Broadcast
self.addEventListener("push", (event) => {
  let payload = {
    title: "RIWAJ Events",
    body: "New updates on wedding decor & planning packages in Rewa!",
    url: "/",
    icon: "/icons/icon-192x192.png",
    badge: "/icons/badge-96x96.png",
  };

  try {
    if (event.data) {
      const data = event.data.json();
      payload = { ...payload, ...data };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/icons/icon-192x192.png",
    badge: payload.badge || "/icons/badge-96x96.png",
    tag: payload.tag || "riwaj-notification",
    renotify: true,
    requireInteraction: false,
    timestamp: payload.timestamp || Date.now(),
    vibrate: [150, 70, 150],
    data: {
      url: payload.url || "/",
    },
    actions: [
      { action: "explore", title: "View Details" },
      { action: "close", title: "Dismiss" },
    ],
  };

  if (payload.image) {
    options.image = payload.image;
  }

  const showNotif = self.registration
    .showNotification(payload.title || "RIWAJ Events", options)
    .catch(() =>
      // Safe minimal fallback for browsers that reject actions/vibrate/image
      self.registration.showNotification(payload.title || "RIWAJ Events", {
        body: payload.body,
        icon: payload.icon || "/icons/icon-192x192.png",
        data: { url: payload.url || "/" },
      })
    );

  // Also broadcast to all open website tabs so an in-app popup appears immediately
  const notifyOpenTabs = self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        try {
          client.postMessage({
            type: "RIWAJ_PUSH_RECEIVED",
            payload,
          });
        } catch {
          // ignore
        }
      }
    })
    .catch(() => {});

  event.waitUntil(Promise.all([showNotif, notifyOpenTabs]));
});

// Notification Click Handler
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "close") return;

  const rawUrl = event.notification.data?.url || "/";
  let targetUrl = rawUrl;
  try {
    targetUrl = new URL(rawUrl, self.location.origin).href;
  } catch {
    targetUrl = self.location.origin + "/";
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && "focus" in client) {
          return client.focus();
        }
      }
      for (const client of clientList) {
        try {
          if (new URL(client.url).origin === self.location.origin && "focus" in client && "navigate" in client) {
            return client.navigate(targetUrl).then((navigated) => navigated?.focus() || client.focus());
          }
        } catch {
          // ignore
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// Re-sync subscription automatically when browser rotates push endpoint
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const res = await fetch("/api/public/push/vapid-key", { cache: "no-store" });
        const data = await res.json();
        if (!data?.publicKey) return;

        const padding = "=".repeat((4 - (data.publicKey.length % 4)) % 4);
        const base64 = (data.publicKey + padding).replace(/-/g, "+").replace(/_/g, "/");
        const raw = atob(base64);
        const key = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i);

        const newSub =
          event.newSubscription ||
          (await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          }));

        await fetch("/api/public/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: newSub.toJSON() }),
        });
      } catch (err) {
        console.warn("pushsubscriptionchange sync failed:", err);
      }
    })()
  );
});
