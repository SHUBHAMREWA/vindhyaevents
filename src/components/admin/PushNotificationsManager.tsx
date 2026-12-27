"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  BellRing,
  Send,
  Users,
  History,
  Settings,
  RefreshCw,
  Trash2,
  Smartphone,
  Monitor,
  Tablet,
  Globe,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  Upload,
  ExternalLink,
  Search,
  KeyRound,
  Image as ImageIcon,
  X,
} from "lucide-react";
import {
  getCurrentPushSubscription,
  getNotificationPermission,
  isPushSupported,
  subscribeBrowserToPush,
  syncGrantedPushSubscription,
  type PushPermissionState,
} from "@/lib/pushClient";

interface PushSubscriber {
  _id: string;
  endpoint: string;
  browser: string;
  deviceType: "Mobile" | "Tablet" | "Desktop";
  isStandalone: boolean;
  isActive: boolean;
  lastSuccessAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

interface PushLog {
  _id: string;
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
  errorDetails?: string[];
  createdAt: string;
}

interface PushStats {
  total: number;
  active: number;
  inactive: number;
  desktop: number;
  mobile: number;
  tablet: number;
  browser: number;
  pwa: number;
  notificationsSent: number;
  totalDelivered: number;
}

interface VapidInfo {
  publicKey: string;
  subject: string;
  source: "env" | "database" | "generated";
  configured: boolean;
}

interface PushNotificationsManagerProps {
  refreshSignal?: number;
  onSubscriberCountChange?: (activeCount: number) => void;
  handleFileUpload?: (file: File) => Promise<{ url: string; public_id?: string } | null | undefined>;
  uploadingImage?: boolean;
}

const QUICK_URLS = [
  { label: "Home", value: "/" },
  { label: "Services", value: "/services" },
  { label: "Gallery", value: "/gallery" },
  { label: "Catalog", value: "/catalog" },
  { label: "Book Now", value: "/book" },
  { label: "Contact", value: "/contact" },
];

export default function PushNotificationsManager({
  refreshSignal = 0,
  onSubscriberCountChange,
  handleFileUpload,
  uploadingImage = false,
}: PushNotificationsManagerProps) {
  const [subTab, setSubTab] = useState<"compose" | "subscribers" | "history" | "settings">("compose");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [stats, setStats] = useState<PushStats>({
    total: 0,
    active: 0,
    inactive: 0,
    desktop: 0,
    mobile: 0,
    tablet: 0,
    browser: 0,
    pwa: 0,
    notificationsSent: 0,
    totalDelivered: 0,
  });
  const [subscribers, setSubscribers] = useState<PushSubscriber[]>([]);
  const [logs, setLogs] = useState<PushLog[]>([]);
  const [vapid, setVapid] = useState<VapidInfo>({
    publicKey: "",
    subject: "mailto:riwajweddingplanner@gmail.com",
    source: "database",
    configured: false,
  });

  // Compose state
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [image, setImage] = useState("");
  const [sending, setSending] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  // Filters & feedback
  const [searchSub, setSearchSub] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [subjectDraft, setSubjectDraft] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [subscribingDevice, setSubscribingDevice] = useState(false);
  const [devicePermission, setDevicePermission] = useState<PushPermissionState>("default");
  const [deviceSubscribed, setDeviceSubscribed] = useState(false);

  const checkDeviceStatus = useCallback(async () => {
    if (!isPushSupported()) {
      setDevicePermission("unsupported");
      setDeviceSubscribed(false);
      return;
    }
    const perm = getNotificationPermission();
    setDevicePermission(perm);
    if (perm === "granted") {
      const sub = await getCurrentPushSubscription();
      setDeviceSubscribed(Boolean(sub));
    } else {
      setDeviceSubscribed(false);
    }
  }, []);

  const notify = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 5000);
  };

  const fetchPushData = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetch("/api/admin/push", { cache: "no-store" });
        const data = await res.json();
        if (data.success) {
          setStats(data.stats);
          setSubscribers(data.subscribers || []);
          setLogs(data.logs || []);
          if (data.vapid) {
            setVapid(data.vapid);
            setSubjectDraft(data.vapid.subject || "");
          }
          onSubscriberCountChange?.(data.stats?.active ?? 0);
        } else {
          notify("error", data.message || "Failed to load push notifications data.");
        }
      } catch (err) {
        console.error("Push fetch error:", err);
        notify("error", "Could not reach push notification API.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onSubscriberCountChange]
  );

  useEffect(() => {
    const init = async () => {
      // If admin already allowed notifications in Chrome, auto-sync before loading list
      if (isPushSupported() && getNotificationPermission() === "granted") {
        await syncGrantedPushSubscription().catch(() => {});
      }
      await checkDeviceStatus();
      await fetchPushData(false);
    };
    init();
  }, [fetchPushData, checkDeviceStatus]);

  const handleSubscribeThisDevice = async () => {
    if (subscribingDevice) return;
    setSubscribingDevice(true);
    try {
      const res = await subscribeBrowserToPush();
      await checkDeviceStatus();
      if (res.ok) {
        notify("success", "This device is now subscribed and ready to receive notifications!");
        await fetchPushData(true);
      } else {
        notify("error", res.message || "Could not subscribe this device.");
      }
    } finally {
      setSubscribingDevice(false);
    }
  };

  useEffect(() => {
    if (refreshSignal > 0) {
      fetchPushData(true);
    }
  }, [refreshSignal, fetchPushData]);

  const filteredSubscribers = useMemo(() => {
    const q = searchSub.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(
      (s) =>
        s.browser.toLowerCase().includes(q) ||
        s.deviceType.toLowerCase().includes(q) ||
        s.endpoint.toLowerCase().includes(q) ||
        (s.isStandalone ? "pwa app" : "browser").includes(q)
    );
  }, [subscribers, searchSub]);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !handleFileUpload) return;
    const uploaded = await handleFileUpload(file);
    if (uploaded?.url) {
      setImage(uploaded.url);
      notify("success", "Banner image uploaded for notification.");
    }
    e.target.value = "";
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      notify("error", "Please enter both a notification title and message.");
      return;
    }
    if (stats.active === 0) {
      notify("error", "There are no active subscribers yet.");
      return;
    }
    const ok = window.confirm(
      `Send this push notification to ${stats.active} active subscriber${stats.active === 1 ? "" : "s"}?\n\nTitle: ${title.trim()}`
    );
    if (!ok) return;

    setSending(true);
    try {
      const res = await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || "/",
          image: image.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        notify("success", data.message || "Push notification sent!");
        setTitle("");
        setBody("");
        setImage("");
        setUrl("/");
        await fetchPushData(true);
        setSubTab("history");
      } else {
        notify("error", data.message || "Failed to send notification.");
      }
    } catch {
      notify("error", "Network error while sending notification.");
    } finally {
      setSending(false);
    }
  };

  const handleTestSubscriber = async (sub: PushSubscriber) => {
    setTestingId(sub._id);
    try {
      const res = await fetch("/api/admin/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscriberId: sub._id,
          title: "RIWAJ Test Notification",
          body: `Test message sent to your ${sub.browser} (${sub.deviceType}) device!`,
          url: "/",
        }),
      });
      const data = await res.json();
      if (data.success && data.summary?.sentCount > 0) {
        notify("success", data.message);
      } else {
        notify("error", data.message || "Test delivery failed.");
      }
      await fetchPushData(true);
    } catch {
      notify("error", "Error sending test notification.");
    } finally {
      setTestingId(null);
    }
  };

  const handleDeleteSubscriber = async (id: string) => {
    if (!window.confirm("Remove this push subscriber?")) return;
    try {
      const res = await fetch(`/api/admin/push?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        notify("success", "Subscriber removed.");
        fetchPushData(true);
      } else {
        notify("error", data.message || "Delete failed.");
      }
    } catch {
      notify("error", "Failed to delete subscriber.");
    }
  };

  const handleDeleteLog = async (logId: string) => {
    if (!window.confirm("Delete this notification log entry?")) return;
    try {
      const res = await fetch(`/api/admin/push?logId=${encodeURIComponent(logId)}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        notify("success", "Log deleted.");
        fetchPushData(true);
      } else {
        notify("error", data.message || "Delete failed.");
      }
    } catch {
      notify("error", "Failed to delete log.");
    }
  };

  const handleLocalOsTest = async () => {
    if (!isPushSupported()) {
      notify("error", "Notifications are not supported in this browser.");
      return;
    }
    if (Notification.permission !== "granted") {
      notify("error", "Please allow/subscribe notifications on this device first.");
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (reg && reg.active) {
        await reg.showNotification("RIWAJ Local Banner Test", {
          body: "Agar ye popup dikh raha hai, toh Chrome & Windows notifications ON hain!",
          icon: "/icons/icon-192x192.png",
          badge: "/icons/badge-96x96.png",
          tag: `riwaj-local-test-${Date.now()}`,
        });
      } else {
        new Notification("RIWAJ Local Banner Test", {
          body: "Agar ye popup dikh raha hai, toh Chrome & Windows notifications ON hain!",
          icon: "/icons/icon-192x192.png",
        });
      }
      notify(
        "success",
        "Local OS test fired! Agar screen par banner nahi dikha, toh Windows/Phone Do Not Disturb ya Chrome notification settings check karein."
      );
    } catch (err) {
      notify("error", `Local test error: ${(err as Error).message}`);
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/push", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subjectDraft.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setVapid(data.vapid);
        notify("success", data.message);
      } else {
        notify("error", data.message || "Could not update settings.");
      }
    } catch {
      notify("error", "Error updating settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRegenerateKeys = async () => {
    const ok = window.confirm(
      "WARNING: Generating new VAPID keys will invalidate all existing push subscriptions! Existing visitors will have to subscribe again.\n\nProceed?"
    );
    if (!ok) return;
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/push", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateKeys: true }),
      });
      const data = await res.json();
      if (data.success) {
        setVapid(data.vapid);
        notify("success", data.message);
      } else {
        notify("error", data.message || "Failed to regenerate keys.");
      }
    } catch {
      notify("error", "Error regenerating keys.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCopyKey = async () => {
    if (!vapid.publicKey) return;
    try {
      await navigator.clipboard.writeText(vapid.publicKey);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      notify("error", "Copy failed.");
    }
  };

  const getDeviceIcon = (deviceType: string) => {
    if (deviceType === "Mobile") return Smartphone;
    if (deviceType === "Tablet") return Tablet;
    return Monitor;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-2xl font-serif font-bold text-gray-900">Push Notifications</h2>
              <p className="text-xs sm:text-sm text-gray-500">
                Send browser &amp; PWA notifications to subscribed visitors — even when the site is closed
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {!deviceSubscribed && devicePermission !== "unsupported" && (
            <button
              type="button"
              onClick={handleSubscribeThisDevice}
              disabled={subscribingDevice}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {subscribingDevice ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <BellRing className="w-3.5 h-3.5" />
              )}
              <span>
                {subscribingDevice
                  ? "Subscribing..."
                  : devicePermission === "granted"
                  ? "Sync This Device"
                  : "Subscribe This Device"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLocalOsTest}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold shadow-sm transition-colors cursor-pointer"
            title="Test whether Chrome/Windows OS allows showing notification banners"
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>Test OS Banner</span>
          </button>
          <button
            type="button"
            onClick={() => fetchPushData(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-rose-600" : ""}`} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${
            toast.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Active Subscribers</p>
          <p className="text-2xl sm:text-3xl font-bold text-gray-900 mt-1">{stats.active}</p>
          <p className="text-[11px] text-emerald-600 font-medium mt-1">
            Ready to receive notifications
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">By Device</p>
          <p className="text-lg sm:text-xl font-bold text-gray-900 mt-1.5 flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1 text-sm">
              <Smartphone className="w-3.5 h-3.5 text-rose-500" /> {stats.mobile}
            </span>
            <span className="inline-flex items-center gap-1 text-sm">
              <Monitor className="w-3.5 h-3.5 text-blue-500" /> {stats.desktop}
            </span>
            <span className="inline-flex items-center gap-1 text-sm">
              <Tablet className="w-3.5 h-3.5 text-amber-500" /> {stats.tablet}
            </span>
          </p>
          <p className="text-[11px] text-gray-500 mt-1.5">Mobile / Desktop / Tablet</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Browser vs PWA</p>
          <p className="text-lg sm:text-xl font-bold text-gray-900 mt-1.5 flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1 text-sm">
              <Globe className="w-3.5 h-3.5 text-indigo-500" /> {stats.browser} Web
            </span>
            <span className="inline-flex items-center gap-1 text-sm">
              <Smartphone className="w-3.5 h-3.5 text-emerald-500" /> {stats.pwa} App
            </span>
          </p>
          <p className="text-[11px] text-gray-500 mt-1.5">No PWA install required</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <p className="text-[11px] uppercase tracking-wider font-bold text-gray-400">Broadcasts Sent</p>
          <p className="text-2xl sm:text-3xl font-bold text-gray-900 mt-1">{stats.notificationsSent}</p>
          <p className="text-[11px] text-gray-500 mt-1">{stats.totalDelivered} total deliveries</p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-gray-100/80 p-1.5 rounded-2xl border border-gray-200/70">
        {[
          { id: "compose", label: "Compose & Send", icon: Send },
          { id: "subscribers", label: `Subscribers (${stats.total})`, icon: Users },
          { id: "history", label: `History (${logs.length})`, icon: History },
          { id: "settings", label: "Setup & Keys", icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id as typeof subTab)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? "bg-white text-rose-600 shadow-sm border border-gray-200/80"
                  : "text-gray-600 hover:text-gray-900 hover:bg-white/60"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 flex flex-col items-center justify-center text-gray-500 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
          <span className="text-sm font-medium">Loading push notifications...</span>
        </div>
      ) : (
        <>
          {/* COMPOSE & SEND */}
          {subTab === "compose" && (
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
              <form
                onSubmit={handleSendBroadcast}
                className="xl:col-span-3 bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h3 className="font-serif text-lg font-bold text-gray-900">New Broadcast Notification</h3>
                  <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-bold">
                    {stats.active} Active Target{stats.active === 1 ? "" : "s"}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Notification Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. Royal Wedding Season Bookings Now Open!"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 outline-none text-sm"
                    required
                  />
                  <p className="text-[11px] text-gray-400 mt-1 text-right">{title.length}/120</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Message Body *
                  </label>
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={3}
                    maxLength={300}
                    placeholder="e.g. Check out our latest mandap decor setups, catering packages & wedding gallery in Rewa."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 outline-none text-sm resize-y"
                    required
                  />
                  <p className="text-[11px] text-gray-400 mt-1 text-right">{body.length}/300</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Click Destination URL
                  </label>
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="/services or https://riwajweddings.com/gallery"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 outline-none text-sm"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {QUICK_URLS.map((q) => (
                      <button
                        key={q.value}
                        type="button"
                        onClick={() => setUrl(q.value)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          url === q.value
                            ? "bg-rose-50 border-rose-300 text-rose-700"
                            : "bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100"
                        }`}
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Optional Banner Image (Rich Notification)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={image}
                      onChange={(e) => setImage(e.target.value)}
                      placeholder="https://... (recommended 2:1 landscape ratio)"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-rose-400 focus:ring-2 focus:ring-rose-100 outline-none text-sm"
                    />
                    {handleFileUpload && (
                      <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 text-xs font-bold cursor-pointer shrink-0">
                        {uploadingImage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingImage ? "Uploading..." : "Upload"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleImagePick}
                          className="hidden"
                          disabled={uploadingImage}
                        />
                      </label>
                    )}
                    {image && (
                      <button
                        type="button"
                        onClick={() => setImage("")}
                        className="px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={sending || stats.active === 0 || !title.trim() || !body.trim()}
                    className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white font-bold text-sm shadow-md shadow-rose-200 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending to subscribers...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>
                          Send to {stats.active} Active Subscriber{stats.active === 1 ? "" : "s"}
                        </span>
                      </>
                    )}
                  </button>
                  {stats.active === 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-3 mt-2.5 space-y-2.5">
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        <strong>0 subscribers in database yet.</strong> Agar aapne Chrome address bar se Allow kiya hai, toh usse browser ka Push Subscription auto-save nahi hota. Neeche button click karke is device ko register karein aur turant test karein:
                      </p>
                      <button
                        type="button"
                        onClick={handleSubscribeThisDevice}
                        disabled={subscribingDevice}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {subscribingDevice ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <BellRing className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {subscribingDevice
                            ? "Subscribing this device..."
                            : devicePermission === "granted"
                            ? "Sync & Add This Device as Subscriber"
                            : "Subscribe This Device Now"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </form>

              {/* Live Preview Card */}
              <div className="xl:col-span-2 space-y-4">
                <div className="bg-gradient-to-br from-gray-900 via-gray-800 to-slate-900 rounded-2xl p-5 text-white shadow-lg">
                  <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold mb-3">
                    Live Chrome / Android Preview
                  </p>

                  <div className="bg-white/95 text-gray-900 rounded-2xl shadow-xl overflow-hidden border border-white/20">
                    <div className="p-3.5">
                      <div className="flex items-start gap-3">
                        <img
                          src="/icons/icon-192x192.png"
                          alt="RIWAJ"
                          className="w-10 h-10 rounded-xl object-cover shrink-0 border border-gray-100"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                              riwajweddings.com
                            </span>
                            <span className="text-[10px] text-gray-400 shrink-0">now</span>
                          </div>
                          <h4 className="font-bold text-sm text-gray-900 leading-snug mt-0.5 break-words">
                            {title.trim() || "Your Notification Title"}
                          </h4>
                          <p className="text-xs text-gray-600 mt-0.5 leading-relaxed break-words">
                            {body.trim() || "Your message will appear here in Chrome, Edge, Android, and desktop notification centers."}
                          </p>
                        </div>
                      </div>

                      {image.trim() && (
                        <div className="mt-3 rounded-xl overflow-hidden border border-gray-200 bg-gray-100 aspect-[2/1] relative">
                          <img
                            src={image.trim()}
                            alt="Notification banner preview"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = "none";
                            }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="border-t border-gray-200/80 grid grid-cols-2 divide-x divide-gray-200/80 text-center bg-gray-50">
                      <span className="py-2 text-[11px] font-bold text-rose-700">View Details</span>
                      <span className="py-2 text-[11px] font-semibold text-gray-500">Dismiss</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-gray-300 mt-3 flex items-center gap-1.5">
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">Opens: {url.trim() || "/"}</span>
                  </p>
                </div>

                <div className="bg-rose-50/70 border border-rose-100 rounded-2xl p-4 space-y-2 text-xs text-rose-900">
                  <p className="font-bold flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5 text-rose-600" />
                    How Background Delivery Works
                  </p>
                  <ul className="space-y-1 text-[11px] text-rose-800/90 list-disc list-inside leading-relaxed">
                    <li>Works in Chrome, Edge, Firefox &amp; Android even if the user closes the tab.</li>
                    <li>No PWA installation required — regular web visitors can subscribe directly.</li>
                    <li>If a user&apos;s device is offline, push servers retry for up to 24 hours.</li>
                    <li>Expired or unsubscribed endpoints are cleaned up automatically on send.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* SUBSCRIBERS LIST */}
          {subTab === "subscribers" && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchSub}
                    onChange={(e) => setSearchSub(e.target.value)}
                    placeholder="Filter by browser, device, Web/PWA..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:border-rose-400 outline-none"
                  />
                </div>
                <span className="text-xs text-gray-500 font-medium">
                  Showing {filteredSubscribers.length} of {subscribers.length} subscribers
                </span>
              </div>

              {filteredSubscribers.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm text-gray-500">
                    No push subscribers match your view yet.
                  </p>
                  {devicePermission !== "unsupported" && (
                    <button
                      type="button"
                      onClick={handleSubscribeThisDevice}
                      disabled={subscribingDevice}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      {subscribingDevice ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BellRing className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {devicePermission === "granted"
                          ? "Sync This Device to Database"
                          : "Subscribe This Device"}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs min-w-[680px]">
                    <thead className="bg-gray-50 text-gray-500 uppercase tracking-wider text-[10px] border-b border-gray-100">
                      <tr>
                        <th className="py-3 px-4 font-bold">Device &amp; Browser</th>
                        <th className="py-3 px-4 font-bold">Source</th>
                        <th className="py-3 px-4 font-bold">Status</th>
                        <th className="py-3 px-4 font-bold">Subscribed</th>
                        <th className="py-3 px-4 font-bold">Last Delivered</th>
                        <th className="py-3 px-4 font-bold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredSubscribers.map((sub) => {
                        const DevIcon = getDeviceIcon(sub.deviceType);
                        return (
                          <tr key={sub._id} className="hover:bg-gray-50/70">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                  <DevIcon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900">
                                    {sub.browser} • {sub.deviceType}
                                  </p>
                                  <p className="text-[10px] text-gray-400 truncate max-w-[230px]" title={sub.endpoint}>
                                    {sub.endpoint}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  sub.isStandalone
                                    ? "bg-purple-50 text-purple-700"
                                    : "bg-blue-50 text-blue-700"
                                }`}
                              >
                                {sub.isStandalone ? "PWA App" : "Browser"}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  sub.isActive
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-gray-100 text-gray-500"
                                }`}
                              >
                                {sub.isActive ? "Active" : "Inactive"}
                              </span>
                              {sub.lastError && (
                                <p className="text-[10px] text-rose-500 mt-0.5 max-w-[180px] truncate" title={sub.lastError}>
                                  {sub.lastError}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                              {new Date(sub.createdAt).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </td>
                            <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                              {sub.lastSuccessAt
                                ? new Date(sub.lastSuccessAt).toLocaleString("en-IN", {
                                    day: "2-digit",
                                    month: "short",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : "—"}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleTestSubscriber(sub)}
                                  disabled={testingId === sub._id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 font-bold text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  {testingId === sub._id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Send className="w-3 h-3" />
                                  )}
                                  <span>Test</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubscriber(sub._id)}
                                  className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                                  title="Delete subscriber"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* HISTORY */}
          {subTab === "history" && (
            <div className="space-y-3">
              {logs.length === 0 ? (
                <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center text-sm text-gray-500">
                  No notifications have been sent yet.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log._id}
                    className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row gap-4 justify-between"
                  >
                    <div className="flex gap-3.5 min-w-0 flex-1">
                      {log.image ? (
                        <img
                          src={log.image}
                          alt={log.title}
                          className="w-16 h-16 rounded-xl object-cover border border-gray-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                          {log.isTest ? <Send className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-gray-900 text-sm break-words">{log.title}</h4>
                          {log.isTest && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                              Test
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-600 mt-1 leading-relaxed break-words">{log.body}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-gray-500">
                          <span>Target: <code className="text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">{log.url}</code></span>
                          <span>By: {log.sentByAdminName}</span>
                          <span>
                            {new Date(log.createdAt).toLocaleString("en-IN", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        {log.errorDetails && log.errorDetails.length > 0 && (
                          <div className="mt-2 bg-rose-50 border border-rose-100 rounded-lg px-2.5 py-1.5 text-[10px] text-rose-700 space-y-0.5">
                            {log.errorDetails.map((e, i) => (
                              <p key={i}>{e}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700">
                          {log.sentCount} Sent
                        </span>
                        {log.failedCount > 0 && (
                          <span className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700">
                            {log.failedCount} Failed
                          </span>
                        )}
                        {log.removedCount > 0 && (
                          <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700">
                            {log.removedCount} Expired
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(log._id)}
                        className="p-1.5 rounded-lg border border-gray-200 text-gray-400 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                        title="Delete log"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SETUP & VAPID KEYS */}
          {subTab === "settings" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h3 className="font-serif text-lg font-bold text-gray-900 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-rose-600" />
                    VAPID Push Configuration
                  </h3>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                    {vapid.source === "env" ? "Env Variable" : "Auto-stored in DB"}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Public Key (Safe to share with browsers)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={vapid.publicKey}
                      className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-[11px] font-mono text-gray-700"
                    />
                    <button
                      type="button"
                      onClick={handleCopyKey}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer shrink-0"
                    >
                      {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1.5">
                    Private key is kept securely inside MongoDB and is never exposed to browsers or public APIs. Zero <code className="bg-gray-100 px-1 rounded">.env</code> changes required.
                  </p>
                </div>

                <form onSubmit={handleSaveSubject} className="space-y-3 pt-2 border-t border-gray-100">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1.5">
                      VAPID Contact Email (Subject)
                    </label>
                    <input
                      type="text"
                      value={subjectDraft}
                      onChange={(e) => setSubjectDraft(e.target.value)}
                      placeholder="mailto:riwajweddingplanner@gmail.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 focus:border-rose-400 outline-none text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingSettings ? "Saving..." : "Save Contact Email"}
                  </button>
                </form>
              </div>

              <div className="bg-white rounded-2xl border border-amber-200/80 shadow-sm p-5 sm:p-6 space-y-4">
                <h3 className="font-serif text-lg font-bold text-gray-900">Key Maintenance</h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  VAPID keys are generated automatically the first time a visitor subscribes or you open this tab. Only regenerate keys if you believe your private key was compromised.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                  Regenerating keys invalidates all existing subscriptions. Visitors will need to click &ldquo;Allow Notifications&rdquo; again.
                </div>
                <button
                  type="button"
                  onClick={handleRegenerateKeys}
                  disabled={savingSettings}
                  className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Regenerate VAPID Keys
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
