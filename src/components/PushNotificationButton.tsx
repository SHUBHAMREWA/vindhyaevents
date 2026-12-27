"use client";

import { useEffect, useState, useCallback } from "react";
import { Bell, BellOff, BellRing, Check, Loader2 } from "lucide-react";
import {
  PUSH_STATE_EVENT,
  getCurrentPushSubscription,
  getNotificationPermission,
  isPushSupported,
  isUserManuallyDisabled,
  subscribeBrowserToPush,
  syncGrantedPushSubscription,
  unsubscribeBrowserFromPush,
  type PushPermissionState,
} from "@/lib/pushClient";
import { useTheme } from "@/context/ThemeContext";

interface PushNotificationButtonProps {
  variant?: "navbar" | "menu" | "footer";
  onActionComplete?: () => void;
}

export default function PushNotificationButton({
  variant = "navbar",
  onActionComplete,
}: PushNotificationButtonProps) {
  const { theme } = useTheme();
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<PushPermissionState>("default");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string>("");

  const syncState = useCallback(async () => {
    const ok = isPushSupported();
    setSupported(ok);
    if (!ok) {
      setPermission("unsupported");
      setSubscribed(false);
      return;
    }
    const perm = getNotificationPermission();
    setPermission(perm);
    if (perm === "granted") {
      if (isUserManuallyDisabled()) {
        setSubscribed(false);
        return;
      }
      const sub = await getCurrentPushSubscription();
      setSubscribed(Boolean(sub));
    } else {
      setSubscribed(false);
    }
  }, []);

  useEffect(() => {
    // Only run initial auto-sync once on mount if user hasn't manually disabled
    const init = async () => {
      if (isPushSupported() && getNotificationPermission() === "granted" && !isUserManuallyDisabled()) {
        const existing = await getCurrentPushSubscription();
        if (!existing) {
          await syncGrantedPushSubscription();
        }
      }
      await syncState();
    };
    init();
    const handler = () => {
      syncState();
    };
    window.addEventListener(PUSH_STATE_EVENT, handler);
    return () => window.removeEventListener(PUSH_STATE_EVENT, handler);
  }, [syncState]);

  const showTempMessage = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 4000);
  };

  const handleClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!supported) {
        showTempMessage("Browser notifications unsupported here. On iPhone/iPad, install via Add to Home Screen.");
        return;
      }

      if (subscribed) {
        const res = await unsubscribeBrowserFromPush();
        showTempMessage(res.message);
      } else {
        const res = await subscribeBrowserToPush();
        showTempMessage(res.message);
        if (res.ok && onActionComplete) onActionComplete();
      }
      await syncState();
    } finally {
      setBusy(false);
    }
  };

  if (variant === "navbar") {
    const title = !supported
      ? "Notifications not supported on this browser"
      : subscribed
      ? "Notifications active — click to turn off"
      : permission === "denied"
      ? "Notifications blocked in browser settings"
      : "Enable notifications for offers & updates";

    return (
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={handleClick}
          disabled={busy}
          title={title}
          aria-label={title}
          className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 border-2 group cursor-pointer disabled:opacity-60 ${
            subscribed
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              : permission === "denied"
              ? "border-gray-200 bg-gray-50 text-gray-400 hover:border-gray-300"
              : "border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300 active:scale-95"
          }`}
          style={!subscribed && permission !== "denied" ? { color: theme.vars["--c-primary"] } : undefined}
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : subscribed ? (
            <BellRing className="w-4 h-4" />
          ) : permission === "denied" ? (
            <BellOff className="w-4 h-4" />
          ) : (
            <Bell className="w-4 h-4 transition-transform duration-300 group-hover:rotate-12" />
          )}

          {!subscribed && supported && permission === "default" && (
            <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500 border border-white" />
            </span>
          )}
          {subscribed && (
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border border-white flex items-center justify-center">
              <Check className="w-2 h-2 text-white stroke-[3]" />
            </span>
          )}
        </button>

        {feedback && (
          <div className="absolute right-0 top-11 w-64 bg-gray-900 text-white text-[11px] leading-snug rounded-xl px-3 py-2 shadow-xl z-[999] pointer-events-none">
            {feedback}
          </div>
        )}
      </div>
    );
  }

  if (variant === "footer") {
    return (
      <div className="mt-2.5">
        <button
          type="button"
          onClick={handleClick}
          disabled={busy}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition-all cursor-pointer border disabled:opacity-60 ${
            subscribed
              ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30"
              : permission === "denied"
              ? "bg-white/5 border-white/15 text-white/50 hover:bg-white/10"
              : "bg-white/10 border-white/25 text-white hover:bg-white/20"
          }`}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : subscribed ? (
            <BellRing className="w-3.5 h-3.5 text-emerald-300" />
          ) : permission === "denied" ? (
            <BellOff className="w-3.5 h-3.5" />
          ) : (
            <Bell className="w-3.5 h-3.5 text-amber-300" />
          )}
          <span>
            {subscribed
              ? "Notifications Enabled"
              : permission === "denied"
              ? "Notifications Blocked"
              : "Enable Notifications"}
          </span>
        </button>
        {feedback && (
          <p className="text-[10px] text-amber-200/90 mt-1.5 leading-snug max-w-[240px]">{feedback}</p>
        )}
      </div>
    );
  }

  // Mobile / Tablet Drawer Menu variant
  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        className={`w-full px-4 py-3 rounded-xl border text-sm font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
          subscribed
            ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            : permission === "denied"
            ? "border-gray-200 bg-gray-50 text-gray-500"
            : "border-rose-200 bg-rose-50/70 text-rose-800 hover:bg-rose-100/80"
        }`}
      >
        <span className="flex items-center gap-2.5 text-left">
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : subscribed ? (
            <BellRing className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : permission === "denied" ? (
            <BellOff className="w-4 h-4 text-gray-400 shrink-0" />
          ) : (
            <Bell className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="leading-tight">
            <span className="block text-sm font-bold">
              {subscribed
                ? "Notifications Active"
                : permission === "denied"
                ? "Notifications Blocked"
                : "Get Notifications"}
            </span>
            <span className="block text-[10px] font-medium opacity-75">
              {subscribed
                ? "Tap to turn off updates"
                : permission === "denied"
                ? "Allow in browser site settings"
                : "Latest offers & event updates"}
            </span>
          </span>
        </span>
        {subscribed ? (
          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
            ON
          </span>
        ) : permission === "default" && supported ? (
          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold shrink-0">
            Allow
          </span>
        ) : null}
      </button>
      {feedback && (
        <p className="text-[11px] text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 mt-1.5 leading-snug">
          {feedback}
        </p>
      )}
    </div>
  );
}
