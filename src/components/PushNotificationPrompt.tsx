"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BellRing, X, Loader2, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  PUSH_STATE_EVENT,
  getCurrentPushSubscription,
  getNotificationPermission,
  isPushSupported,
  markPromptDismissed,
  subscribeBrowserToPush,
  syncGrantedPushSubscription,
  wasPromptRecentlyDismissed,
} from "@/lib/pushClient";
import { useTheme } from "@/context/ThemeContext";

export default function PushNotificationPrompt() {
  const pathname = usePathname();
  const { theme } = useTheme();
  const [visible, setVisible] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [resultMsg, setResultMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isHiddenRoute = pathname?.startsWith("/admin") || pathname?.startsWith("/login");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isPushSupported()) return;

    // If user already granted permission (e.g. via Chrome lock icon / site settings),
    // silently register pushManager subscription and persist it to MongoDB.
    if (getNotificationPermission() === "granted") {
      syncGrantedPushSubscription().catch(() => {});
      return;
    }

    if (isHiddenRoute) return;
    if (getNotificationPermission() !== "default") return;
    if (wasPromptRecentlyDismissed()) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      if (getNotificationPermission() !== "default") return;
      const existing = await getCurrentPushSubscription();
      if (!existing && !cancelled) {
        setVisible(true);
      }
    }, 3000);

    const onPushChanged = () => {
      if (getNotificationPermission() !== "default") {
        setVisible(false);
      }
    };
    window.addEventListener(PUSH_STATE_EVENT, onPushChanged);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(PUSH_STATE_EVENT, onPushChanged);
    };
  }, [isHiddenRoute]);

  const handleDismiss = () => {
    markPromptDismissed();
    setVisible(false);
    setResultMsg(null);
  };

  const handleAllow = async () => {
    setSubscribing(true);
    const res = await subscribeBrowserToPush();
    setSubscribing(false);
    setResultMsg({ ok: res.ok, text: res.message });

    if (res.ok) {
      window.setTimeout(() => {
        setVisible(false);
        setResultMsg(null);
      }, 2200);
    } else if (res.permission === "denied") {
      markPromptDismissed();
      window.setTimeout(() => {
        setVisible(false);
        setResultMsg(null);
      }, 3200);
    }
  };

  if (isHiddenRoute) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.96 }}
          transition={{ duration: 0.28, ease: "easeOut" }}
          className="fixed bottom-20 left-3 right-3 sm:right-auto sm:left-5 sm:bottom-5 z-[60] sm:max-w-[360px]"
          role="dialog"
          aria-label="Enable push notifications"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-rose-100 overflow-hidden">
            <div
              className="h-1 w-full"
              style={{
                background: `linear-gradient(to right, ${theme.vars["--c-primary"]}, #f59e0b)`,
              }}
            />
            <div className="p-4">
              <div className="flex items-start gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm"
                  style={{
                    background: `linear-gradient(135deg, ${theme.vars["--c-primary"]}, ${theme.vars["--c-primary-dark"]})`,
                  }}
                >
                  <BellRing className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-serif font-bold text-gray-900 text-sm leading-snug">
                      Stay Updated with RIWAJ Events
                    </h4>
                    <button
                      type="button"
                      onClick={handleDismiss}
                      aria-label="Dismiss notification prompt"
                      className="text-gray-400 hover:text-gray-600 p-0.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                    Allow notifications to get wedding decor ideas, seasonal packages &amp; updates right in your browser — even when the site is closed.
                  </p>
                </div>
              </div>

              {resultMsg && (
                <div
                  className={`mt-3 text-xs rounded-xl px-3 py-2 flex items-center gap-2 ${
                    resultMsg.ok
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-amber-50 text-amber-800 border border-amber-200"
                  }`}
                >
                  {resultMsg.ok && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  <span>{resultMsg.text}</span>
                </div>
              )}

              {!resultMsg?.ok && (
                <div className="flex items-center gap-2 mt-3.5">
                  <button
                    type="button"
                    onClick={handleAllow}
                    disabled={subscribing}
                    className="flex-1 py-2 px-3 rounded-xl text-white text-xs font-bold shadow-sm hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    style={{
                      background: `linear-gradient(to right, ${theme.vars["--c-primary"]}, ${theme.vars["--c-primary-dark"]})`,
                    }}
                  >
                    {subscribing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Enabling...</span>
                      </>
                    ) : (
                      <>
                        <BellRing className="w-3.5 h-3.5" />
                        <span>Allow Notifications</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    disabled={subscribing}
                    className="py-2 px-3.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-600 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Not Now
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
