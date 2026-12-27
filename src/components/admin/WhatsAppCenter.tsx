"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  MessageSquare,
  Search,
  Send,
  CheckCheck,
  Check,
  AlertCircle,
  Clock,
  User,
  Crown,
  Sparkles,
  ExternalLink,
  RefreshCw,
  X,
  FileText,
  Filter,
  Layers,
  Settings,
  Key,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import { CustomerData } from "./CustomerCRM";
import { BookingData } from "./BookingManagement";

export interface WhatsAppLogData {
  _id?: string;
  recipientPhone: string;
  recipientName: string;
  customerId?: string;
  bookingId?: string;
  messageType: string;
  templateCategory?: "Utility" | "Marketing" | "Custom";
  channel: "Meta-Cloud-API" | "Twilio-API" | "PayPerWA-API" | "WhatsApp-Web-Direct";
  messageText: string;
  status: "Sent" | "Delivered" | "Read" | "Failed";
  metaMessageId?: string;
  errorReason?: string;
  sentByAdminName: string;
  sentAt: string;
}

interface WhatsAppCenterProps {
  logs: WhatsAppLogData[];
  customers: CustomerData[];
  bookings: BookingData[];
  onRefreshLogs: () => void;
  initialRecipients?: { phone: string; name: string; customerId?: string; bookingId?: string }[];
  initialDefaultMsg?: string;
}

type TemplateCategory = "Utility" | "Marketing" | "Custom";

interface PresetTemplate {
  id: string;
  label: string;
  type: string;
  category: TemplateCategory;
  text: string;
}

const PRESET_TEMPLATES: PresetTemplate[] = [
  // ── UTILITY TEMPLATES (Transactional / Booking & Payment Updates) ──
  {
    id: "booking_confirm",
    label: "📋 Booking Confirmation & Receipt",
    type: "Booking-Confirmation",
    category: "Utility",
    text: `Namaste {{name}} ji! 🙏\n\nRIWAJ Events me aapka grand event booking successfully confirm ho gaya hai.\n\nHumari decor aur catering team royal execution ke liye tayyar hai. Kisi bhi query ke liye humein call karein.\n\n*RIWAJ Events & Weddings*\nContact: +91 98935 18332`,
  },
  {
    id: "payment_reminder",
    label: "💰 Payment Milestone Reminder",
    type: "Payment-Reminder",
    category: "Utility",
    text: `Namaste {{name}} ji! 🙏\n\nAapke upcoming event ke payment schedule ka reminder:\nKripya pending installment clear karein taaki raw materials aur vendors final lock kiye ja sakein.\n\nUPI / Account details:\nGooglePay/PhonePe: +91 98935 18332\n\nDhanyawad,\n*RIWAJ Events*`,
  },
  {
    id: "event_schedule",
    label: "📅 Event Day Schedule & Team Update",
    type: "Event-Update",
    category: "Utility",
    text: `Namaste {{name}} ji! 🙏\n\nAapke event ki decor aur setup team venue par time se pahunch jayegi. Final walkthrough ya kisi last-minute change ke liye humare coordinator se seedha contact karein.\n\nHelpline: +91 98935 18332\n*RIWAJ Weddings & Events*`,
  },
  // ── MARKETING TEMPLATES (Promotional / Offers & Greetings) ──
  {
    id: "wedding_offer",
    label: "✨ Wedding Season Royal Package Offer",
    type: "Greeting",
    category: "Marketing",
    text: `Namaste {{name}} ji! 🌟\n\nIs wedding season me RIWAJ Events lekar aaya hai exclusive Royal Mandap & Catering packages with complimentary Drone Shoot & Flower Entryway!\n\nApne family function ki date lock karne ke liye aaj hi contact karein: +91 98935 18332.\n\n*RIWAJ Events - The Royal Artistry*`,
  },
  {
    id: "anniversary_wishes",
    label: "🎂 Anniversary / Birthday Royal Wishes",
    type: "Greeting",
    category: "Marketing",
    text: `Namaste {{name}} ji! 💐\n\nRIWAJ Events ki poori team ki taraf se aapko bohot bohot shubhkamnayein! Ishwar aapke jeevan me hamesha khushiyaan aur samriddhi banaye rakhein.\n\nAapke agle parivarik function ke liye humare paas special 10% privilege discount uplabdh hai.\n\nWarm Regards,\n*RIWAJ Events*`,
  },
  {
    id: "festive_promo",
    label: "🪔 Festive & New Decor Collection",
    type: "Greeting",
    category: "Marketing",
    text: `Namaste {{name}} ji! ✨\n\nRIWAJ Events ne apna naya Floral & Royal Theme Decor Collection launch kiya hai — Haldi, Mehndi, Reception aur Baby Shower ke liye!\n\nEarly booking par special discount ke liye call ya WhatsApp karein: +91 98935 18332.\n\n*RIWAJ Weddings & Events*`,
  },
  // ── CUSTOM ──
  {
    id: "custom",
    label: "✍️ Write Custom Message",
    type: "Custom",
    category: "Custom",
    text: `Namaste {{name}} ji! `,
  },
];

export default function WhatsAppCenter({
  logs,
  customers,
  bookings,
  onRefreshLogs,
  initialRecipients,
  initialDefaultMsg,
}: WhatsAppCenterProps) {
  const [activeSubTab, setActiveSubTab] = useState<"compose" | "history" | "api_config">("compose");
  const [apiProviderTab, setApiProviderTab] = useState<"twilio" | "payperwa" | "meta">("twilio");

  // Meta API Config states (Stored directly in MongoDB SiteSetting collection - no env file required!)
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [businessAccountId, setBusinessAccountId] = useState("");
  const [officialPhone, setOfficialPhone] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");
  const [saveErrorMsg, setSaveErrorMsg] = useState("");

  // Twilio API Config states (Stored separately in MongoDB SiteSetting collection - no env file required!)
  const [twilioAccountSid, setTwilioAccountSid] = useState("");
  const [twilioAuthToken, setTwilioAuthToken] = useState("");
  const [twilioWhatsAppNumber, setTwilioWhatsAppNumber] = useState("");
  const [showTwilioToken, setShowTwilioToken] = useState(false);
  const [savingTwilioConfig, setSavingTwilioConfig] = useState(false);
  const [twilioSaveSuccessMsg, setTwilioSaveSuccessMsg] = useState("");
  const [twilioSaveErrorMsg, setTwilioSaveErrorMsg] = useState("");

  // PayPerWA API Config states (Stored separately in MongoDB SiteSetting collection - no env file required!)
  const [payPerWaApiKey, setPayPerWaApiKey] = useState("");
  const [payPerWaChannelId, setPayPerWaChannelId] = useState("");
  const [payPerWaBaseUrl, setPayPerWaBaseUrl] = useState("https://payperwa.com/api/v1");
  const [showPayPerWaKey, setShowPayPerWaKey] = useState(false);
  const [savingPayPerWaConfig, setSavingPayPerWaConfig] = useState(false);
  const [payPerWaSaveSuccessMsg, setPayPerWaSaveSuccessMsg] = useState("");
  const [payPerWaSaveErrorMsg, setPayPerWaSaveErrorMsg] = useState("");

  // Test connection states
  const [testPhoneNumber, setTestPhoneNumber] = useState("");
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Synced Approved Twilio Templates
  const [syncedTemplates, setSyncedTemplates] = useState<
    {
      sid: string;
      name: string;
      language: string;
      category: TemplateCategory;
      approvalStatus: string;
      rejectionReason?: string;
      body: string;
      headerType?: "image" | "video" | "document" | "text" | "";
      headerMediaUrl?: string;
      headerText?: string;
    }[]
  >([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [templatesError, setTemplatesError] = useState("");
  const [selectedTemplateMedia, setSelectedTemplateMedia] = useState<{
    type: "image" | "video" | "document" | "text" | "";
    url: string;
    text?: string;
  } | null>(null);

  const fetchSyncedTwilioTemplates = async () => {
    setLoadingTemplates(true);
    setTemplatesError("");
    try {
      const res = await fetch("/api/admin/whatsapp/templates");
      const data = await res.json();
      if (data.success) {
        setSyncedTemplates(Array.isArray(data.templates) ? data.templates : []);
      } else {
        setSyncedTemplates([]);
        if (data.configured) {
          setTemplatesError(data.message || "Could not load Twilio templates.");
        }
      }
    } catch (err: any) {
      setTemplatesError(err.message || "Failed to fetch Twilio templates.");
    } finally {
      setLoadingTemplates(false);
    }
  };

  // Synced Approved PayPerWA Templates
  const [syncedPayPerWaTemplates, setSyncedPayPerWaTemplates] = useState<
    {
      sid: string;
      name: string;
      language: string;
      category: TemplateCategory;
      approvalStatus: string;
      rejectionReason?: string;
      body: string;
      headerType?: "image" | "video" | "document" | "text" | "";
      headerMediaUrl?: string;
      headerText?: string;
    }[]
  >([]);
  const [loadingPayPerWaTemplates, setLoadingPayPerWaTemplates] = useState(false);
  const [payPerWaTemplatesError, setPayPerWaTemplatesError] = useState("");

  const fetchSyncedPayPerWaTemplates = async () => {
    setLoadingPayPerWaTemplates(true);
    setPayPerWaTemplatesError("");
    try {
      const res = await fetch("/api/admin/whatsapp/templates?provider=payperwa");
      const data = await res.json();
      if (data.success) {
        setSyncedPayPerWaTemplates(Array.isArray(data.templates) ? data.templates : []);
      } else {
        setSyncedPayPerWaTemplates([]);
        if (data.configured) {
          setPayPerWaTemplatesError(data.message || "Could not load PayPerWA templates.");
        }
      }
    } catch (err: any) {
      setPayPerWaTemplatesError(err.message || "Failed to fetch PayPerWA templates.");
    } finally {
      setLoadingPayPerWaTemplates(false);
    }
  };

  // Load existing API credentials from SiteSetting on component mount
  const fetchApiConfig = async () => {
    try {
      const res = await fetch("/api/admin/settings");
      const data = await res.json();
      if (data.success && data.settings) {
        setPhoneNumberId(data.settings.whatsAppPhoneNumberId || "");
        setAccessToken(data.settings.whatsAppAccessToken || "");
        setBusinessAccountId(data.settings.whatsAppBusinessAccountId || "");
        setOfficialPhone(data.settings.whatsAppNumber || "");
        setTwilioAccountSid(data.settings.twilioAccountSid || "");
        setTwilioAuthToken(data.settings.twilioAuthToken || "");
        setTwilioWhatsAppNumber(data.settings.twilioWhatsAppNumber || "");
        setPayPerWaApiKey(data.settings.payPerWaApiKey || "");
        setPayPerWaChannelId(data.settings.payPerWaChannelId || "");
        setPayPerWaBaseUrl(data.settings.payPerWaBaseUrl || "https://payperwa.com/api/v1");

        if (data.settings.twilioAccountSid && data.settings.twilioAuthToken) {
          fetchSyncedTwilioTemplates();
        }
        if (data.settings.payPerWaApiKey) {
          fetchSyncedPayPerWaTemplates();
        }
      }
    } catch (err) {
      console.error("Failed to load WhatsApp API settings from database:", err);
    }
  };

  useEffect(() => {
    fetchApiConfig();
  }, []);

  const isApiConfigured = Boolean(phoneNumberId.trim() && accessToken.trim());
  const isTwilioConfigured = Boolean(
    twilioAccountSid.trim() && twilioAuthToken.trim() && twilioWhatsAppNumber.trim()
  );
  const isPayPerWaConfigured = Boolean(payPerWaApiKey.trim());

  // Save Meta API config directly to MongoDB database
  const handleSaveApiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setSaveSuccessMsg("");
    setSaveErrorMsg("");

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsAppPhoneNumberId: phoneNumberId.trim(),
          whatsAppAccessToken: accessToken.trim(),
          whatsAppBusinessAccountId: businessAccountId.trim(),
          whatsAppNumber: officialPhone.trim(),
        }),
      });

      const data = await res.json();
      setSavingConfig(false);

      if (data.success) {
        setSaveSuccessMsg("Meta WhatsApp API credentials successfully saved in database! No .env needed.");
        setTimeout(() => setSaveSuccessMsg(""), 5000);
      } else {
        setSaveErrorMsg(data.message || "Failed to save Meta WhatsApp API credentials.");
      }
    } catch (err: any) {
      setSavingConfig(false);
      setSaveErrorMsg(err.message || "Network error while saving API credentials.");
    }
  };

  // Save Twilio API config directly to MongoDB database (completely separate from Meta)
  const handleSaveTwilioConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTwilioConfig(true);
    setTwilioSaveSuccessMsg("");
    setTwilioSaveErrorMsg("");

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          twilioAccountSid: twilioAccountSid.trim(),
          twilioAuthToken: twilioAuthToken.trim(),
          twilioWhatsAppNumber: twilioWhatsAppNumber.trim(),
        }),
      });

      const data = await res.json();
      setSavingTwilioConfig(false);

      if (data.success) {
        setTwilioSaveSuccessMsg("Twilio WhatsApp API credentials successfully saved in database! Ready to send via Twilio.");
        setTimeout(() => setTwilioSaveSuccessMsg(""), 5000);
      } else {
        setTwilioSaveErrorMsg(data.message || "Failed to save Twilio API credentials.");
      }
    } catch (err: any) {
      setSavingTwilioConfig(false);
      setTwilioSaveErrorMsg(err.message || "Network error while saving Twilio credentials.");
    }
  };

  // Save PayPerWA API config directly to MongoDB database (completely separate from Twilio & Meta)
  const handleSavePayPerWaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayPerWaConfig(true);
    setPayPerWaSaveSuccessMsg("");
    setPayPerWaSaveErrorMsg("");

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payPerWaApiKey: payPerWaApiKey.trim(),
          payPerWaChannelId: payPerWaChannelId.trim(),
          payPerWaBaseUrl: payPerWaBaseUrl.trim() || "https://payperwa.com/api/v1",
        }),
      });

      const data = await res.json();
      setSavingPayPerWaConfig(false);

      if (data.success) {
        setPayPerWaSaveSuccessMsg(
          "PayPerWA API credentials successfully saved in database! Ready to send via PayPerWA."
        );
        fetchSyncedPayPerWaTemplates();
        setTimeout(() => setPayPerWaSaveSuccessMsg(""), 5000);
      } else {
        setPayPerWaSaveErrorMsg(data.message || "Failed to save PayPerWA API credentials.");
      }
    } catch (err: any) {
      setSavingPayPerWaConfig(false);
      setPayPerWaSaveErrorMsg(err.message || "Network error while saving PayPerWA credentials.");
    }
  };

  // Send a live test message to verify the credentials
  const handleTestApiConnection = async (
    e: React.FormEvent,
    provider: "meta" | "twilio" | "payperwa" = "meta"
  ) => {
    e.preventDefault();
    if (!testPhoneNumber.trim()) {
      alert("Please enter a WhatsApp number to receive the test message.");
      return;
    }

    setTestingConnection(true);
    setTestResult(null);

    try {
      const res = await fetch("/api/admin/whatsapp/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testPhone: testPhoneNumber.trim(), provider }),
      });

      const data = await res.json();
      setTestingConnection(false);
      setTestResult({
        success: data.success,
        message: data.message,
      });

      if (data.success) {
        onRefreshLogs();
      }
    } catch (err: any) {
      setTestingConnection(false);
      setTestResult({
        success: false,
        message: err.message || "Network error during test message dispatch.",
      });
    }
  };

  // Compose states
  const [recipients, setRecipients] = useState<
    { phone: string; name: string; customerId?: string; bookingId?: string }[]
  >(initialRecipients || []);
  const [singlePhoneInput, setSinglePhoneInput] = useState("");
  const [singleNameInput, setSingleNameInput] = useState("");
  const [messageText, setMessageText] = useState(
    initialDefaultMsg || PRESET_TEMPLATES[0].text
  );
  const [channel, setChannel] = useState<
    "Meta-Cloud-API" | "Twilio-API" | "PayPerWA-API" | "WhatsApp-Web-Direct"
  >("Twilio-API");
  const [templateCategory, setTemplateCategory] = useState<TemplateCategory>("Utility");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("booking_confirm");
  const [twilioContentSid, setTwilioContentSid] = useState<string>("");
  const [payPerWaTemplateName, setPayPerWaTemplateName] = useState<string>("");
  const [messageType, setMessageType] = useState<string>("Booking-Confirmation");
  const [sending, setSending] = useState(false);
  const [refreshingLogs, setRefreshingLogs] = useState(false);
  const [sendResultSummary, setSendResultSummary] = useState<string>("");

  // History states
  const [historySearch, setHistorySearch] = useState("");
  const [historyChannelFilter, setHistoryChannelFilter] = useState("all");
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState("all");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("all");
  const [viewLogDetail, setViewLogDetail] = useState<WhatsAppLogData | null>(null);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (historySearch.trim()) {
        const q = historySearch.toLowerCase();
        const mName = l.recipientName?.toLowerCase().includes(q);
        const mPhone = l.recipientPhone?.toLowerCase().includes(q);
        const mText = l.messageText?.toLowerCase().includes(q);
        const mAdmin = l.sentByAdminName?.toLowerCase().includes(q);
        if (!mName && !mPhone && !mText && !mAdmin) return false;
      }
      if (historyChannelFilter !== "all" && l.channel !== historyChannelFilter) return false;
      if (historyCategoryFilter !== "all" && (l.templateCategory || "Custom") !== historyCategoryFilter)
        return false;
      if (historyStatusFilter !== "all" && l.status !== historyStatusFilter) return false;
      return true;
    });
  }, [logs, historySearch, historyChannelFilter, historyCategoryFilter, historyStatusFilter]);

  // Handle template selection
  const handleSelectTemplate = (tpl: PresetTemplate) => {
    setSelectedTemplateId(tpl.id);
    setTemplateCategory(tpl.category);
    setMessageText(tpl.text);
    setMessageType(tpl.type);
  };

  // Quick recipient pickers
  const handleAddAllHighValue = () => {
    const vip = customers.filter((c) => c.customerTier === "High-Value");
    const formatted = vip.map((c) => ({
      phone: c.whatsappNumber || c.phone,
      name: c.name,
      customerId: c._id!,
    }));
    setRecipients(formatted);
  };

  const handleAddAllCustomers = () => {
    const all = customers.map((c) => ({
      phone: c.whatsappNumber || c.phone,
      name: c.name,
      customerId: c._id!,
    }));
    setRecipients(all);
  };

  const handleAddSingleManual = () => {
    if (!singlePhoneInput.trim()) return;
    setRecipients([
      ...recipients,
      {
        phone: singlePhoneInput.trim(),
        name: singleNameInput.trim() || "Customer",
      },
    ]);
    setSinglePhoneInput("");
    setSingleNameInput("");
  };

  // Send WhatsApp Action
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recipients.length === 0) {
      alert("Please specify at least one recipient.");
      return;
    }
    if (!messageText.trim() && !(channel === "Twilio-API" && twilioContentSid.trim())) {
      alert("Message text cannot be empty.");
      return;
    }

    setSending(true);
    setSendResultSummary("");

    try {
      const res = await fetch("/api/admin/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients,
          messageText,
          channel,
          messageType,
          templateCategory,
          twilioContentSid: channel === "Twilio-API" ? twilioContentSid.trim() : undefined,
          payPerWaTemplateName: channel === "PayPerWA-API" ? payPerWaTemplateName.trim() : undefined,
        }),
      });

      const data = await res.json();
      setSending(false);

      if (data.success) {
        setSendResultSummary(data.message);
        onRefreshLogs();

        // If Direct Web mode, open the first recipient in a new tab
        if (channel === "WhatsApp-Web-Direct" && data.results?.[0]?.directUrl) {
          window.open(data.results[0].directUrl, "_blank");
        }
      } else {
        alert(data.message || "Failed to dispatch messages");
      }
    } catch (err: any) {
      setSending(false);
      alert(err.message || "Network error while sending messages");
    }
  };

  return (
    <div className="space-y-5 pb-28 sm:pb-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
              <MessageSquare className="w-5 h-5" />
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-gray-900 font-serif leading-tight">
              WhatsApp Communication &amp; Logs
            </h2>
          </div>
          <p className="text-[11px] sm:text-xs text-gray-500 mt-1 leading-normal">
            Bulk/1-on-1 messages via Twilio, PayPerWA, Meta Official Cloud API, or Direct WhatsApp Web.
          </p>
        </div>

        {/* Sub-tab toggle - Full width segmented control on mobile */}
        <div className="w-full md:w-auto flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={async () => {
            setRefreshingLogs(true);
            try {
              await Promise.resolve(onRefreshLogs());
            } finally {
              setTimeout(() => setRefreshingLogs(false), 500);
            }
          }}
          disabled={refreshingLogs}
          className="p-2 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-colors shadow-2xs shrink-0 cursor-pointer disabled:opacity-60"
          title="Refresh only WhatsApp Logs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshingLogs ? "animate-spin text-emerald-600" : ""}`} />
        </button>
        <div className="flex-1 md:flex-initial flex bg-gray-100/90 p-1 rounded-2xl text-xs font-bold gap-1 shadow-inner overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveSubTab("compose")}
            className={`flex-1 md:flex-initial py-2 px-3 rounded-xl transition-all whitespace-nowrap text-center text-[11px] sm:text-xs ${
              activeSubTab === "compose"
                ? "bg-white text-gray-900 shadow-xs font-bold"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            💬 Compose
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab("history");
              onRefreshLogs();
            }}
            className={`flex-1 md:flex-initial py-2 px-3 rounded-xl transition-all whitespace-nowrap text-center text-[11px] sm:text-xs ${
              activeSubTab === "history"
                ? "bg-white text-gray-900 shadow-xs font-bold"
                : "text-gray-500 hover:text-gray-800"
            }`}
          >
            📜 History ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab("api_config");
              fetchApiConfig();
            }}
            className={`flex-1 md:flex-initial py-2 px-3 rounded-xl transition-all flex items-center justify-center gap-1.5 whitespace-nowrap text-[11px] sm:text-xs ${
              activeSubTab === "api_config"
                ? "bg-white text-emerald-800 shadow-xs ring-1 ring-emerald-400 font-bold"
                : "text-emerald-700 bg-emerald-50/70 hover:bg-emerald-100"
            }`}
          >
            <Settings className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>API Config</span>
            {isApiConfigured || isTwilioConfigured || isPayPerWaConfigured ? (
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="API Configured" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" title="API Not Configured" />
            )}
          </button>
        </div>
        </div>
      </div>

      {/* ── SUB-TAB 1: COMPOSE & BROADCAST ── */}
      {activeSubTab === "compose" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form: 7 Cols */}
          <div className="lg:col-span-7 bg-white p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-200 shadow-2xs space-y-4 sm:space-y-5 text-xs">
            {/* Direct Quick Settings Card for API */}
            <div className="p-3.5 sm:p-4 bg-gradient-to-br from-purple-50/80 via-emerald-50/40 to-white rounded-2xl border border-purple-200/80 shadow-2xs space-y-2.5">
              <div className="flex items-start sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Key className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-gray-900 text-xs sm:text-sm truncate">
                      Twilio &amp; Meta WhatsApp API Setup
                    </h4>
                    <p className="text-[10px] text-gray-500 truncate">
                      Stored directly in MongoDB (No .env file needed)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isTwilioConfigured
                        ? "bg-purple-100 text-purple-800 border border-purple-200"
                        : "bg-amber-100 text-amber-800 border border-amber-200"
                    }`}
                  >
                    Twilio: {isTwilioConfigured ? "Ready" : "Missing"}
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isApiConfigured
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                        : "bg-gray-100 text-gray-600 border border-gray-200"
                    }`}
                  >
                    Meta: {isApiConfigured ? "Ready" : "Off"}
                  </span>
                </div>
              </div>

              <div className="pt-0.5 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setApiProviderTab("twilio");
                    setActiveSubTab("api_config");
                    fetchApiConfig();
                  }}
                  className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 shrink-0" />
                  <span>{isTwilioConfigured ? "Manage Twilio API" : "Setup Twilio API"} →</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApiProviderTab("meta");
                    setActiveSubTab("api_config");
                    fetchApiConfig();
                  }}
                  className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5 shrink-0" />
                  <span>{isApiConfigured ? "Manage Meta API" : "Setup Meta API"} →</span>
                </button>
              </div>
            </div>

            {/* Channel Selection */}
            <div>
              <label className="block font-bold text-gray-800 mb-1.5 flex items-center justify-between">
                <span>Select WhatsApp Delivery Channel</span>
                <span className="text-[10px] text-gray-400 font-normal">Choose Twilio, Meta, or Web</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* 1. Twilio API */}
                <button
                  type="button"
                  onClick={() => setChannel("Twilio-API")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    channel === "Twilio-API"
                      ? "border-purple-500 bg-purple-50/60 ring-1 ring-purple-400"
                      : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-gray-900 text-xs">🟣 Twilio WhatsApp API</span>
                    <span className="text-[9px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                      Templates
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
                    Programmable Twilio API with synced Content Templates &amp; DB-stored keys.
                  </p>
                  {isTwilioConfigured ? (
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-purple-700 bg-purple-50 px-2 py-1 rounded-lg border border-purple-200 font-semibold">
                      <CheckCircle2 className="w-3 h-3 text-purple-600 shrink-0" />
                      <span className="truncate">Connected ({twilioWhatsAppNumber})</span>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center justify-between text-[10px] text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 font-medium">
                      <span className="flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Keys not set</span>
                      </span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setApiProviderTab("twilio");
                          setActiveSubTab("api_config");
                          fetchApiConfig();
                        }}
                        className="font-bold underline text-amber-900 hover:text-black ml-1 cursor-pointer"
                      >
                        Add →
                      </span>
                    </div>
                  )}
                </button>

                {/* 2. PayPerWA API */}
                <button
                  type="button"
                  onClick={() => setChannel("PayPerWA-API")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    channel === "PayPerWA-API"
                      ? "border-orange-500 bg-orange-50/60 ring-1 ring-orange-400"
                      : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-gray-900 text-xs">🟠 PayPerWA API</span>
                    <span className="text-[9px] bg-orange-100 text-orange-800 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                      Pay-per-msg
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
                    Zero monthly fee WhatsApp Cloud API proxy stored directly in MongoDB.
                  </p>
                  {isPayPerWaConfigured ? (
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-orange-700 bg-orange-50 px-2 py-1 rounded-lg border border-orange-200 font-semibold">
                      <CheckCircle2 className="w-3 h-3 text-orange-600 shrink-0" />
                      <span className="truncate">Connected (Key saved)</span>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center justify-between text-[10px] text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 font-medium">
                      <span className="flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Keys not set</span>
                      </span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setApiProviderTab("payperwa");
                          setActiveSubTab("api_config");
                          fetchApiConfig();
                        }}
                        className="font-bold underline text-amber-900 hover:text-black ml-1 cursor-pointer"
                      >
                        Add →
                      </span>
                    </div>
                  )}
                </button>

                {/* 2. Meta Official Cloud API */}
                <button
                  type="button"
                  onClick={() => setChannel("Meta-Cloud-API")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    channel === "Meta-Cloud-API"
                      ? "border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-400"
                      : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-gray-900 text-xs">🚀 Meta Cloud API</span>
                    <span className="text-[9px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                      1k Free/mo
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
                    Direct Meta Graph API batch broadcast with official delivery ticks.
                  </p>
                  {isApiConfigured ? (
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200 font-semibold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="truncate">Connected ({phoneNumberId ? `...${phoneNumberId.slice(-4)}` : "Active"})</span>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center justify-between text-[10px] text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 font-medium">
                      <span className="flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Keys not set</span>
                      </span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setApiProviderTab("meta");
                          setActiveSubTab("api_config");
                          fetchApiConfig();
                        }}
                        className="font-bold underline text-amber-900 hover:text-black ml-1 cursor-pointer"
                      >
                        Add →
                      </span>
                    </div>
                  )}
                </button>

                {/* 3. Direct WhatsApp Web */}
                <button
                  type="button"
                  onClick={() => setChannel("WhatsApp-Web-Direct")}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    channel === "WhatsApp-Web-Direct"
                      ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-400"
                      : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-gray-900 text-xs">🌐 WhatsApp Web</span>
                    <span className="text-[9px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded-full font-bold shrink-0">
                      Free Forever
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
                    Opens pre-filled message in WhatsApp Web / App, auto-logged to DB.
                  </p>
                </button>
              </div>
            </div>

            {/* Recipient Selector */}
            <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-gray-800">
                  Target Recipients ({recipients.length} Selected)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAddAllHighValue}
                    className="px-2 py-1 rounded-md bg-amber-100 text-amber-900 font-bold text-[10px] hover:bg-amber-200 flex items-center gap-1"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    <span>All VIPs</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddAllCustomers}
                    className="px-2 py-1 rounded-md bg-rose-100 text-rose-800 font-bold text-[10px] hover:bg-rose-200"
                  >
                    All Clients ({customers.length})
                  </button>
                  {recipients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRecipients([])}
                      className="px-2 py-1 rounded-md text-gray-500 hover:text-red-600 text-[10px]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Recipient pills */}
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-white rounded-xl border border-gray-200">
                {recipients.map((r, i) => (
                  <span
                    key={i}
                    className="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-800 text-[11px] flex items-center gap-1 font-medium"
                  >
                    <span>
                      {r.name} ({r.phone})
                    </span>
                    <button
                      type="button"
                      onClick={() => setRecipients(recipients.filter((_, idx) => idx !== i))}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {recipients.length === 0 && (
                  <span className="text-gray-400 text-xs italic p-1">
                    No recipients selected. Add clients below or pick from quick buttons above.
                  </span>
                )}
              </div>

              {/* Add manual single phone */}
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Client Name (e.g. Ramesh)"
                  value={singleNameInput}
                  onChange={(e) => setSingleNameInput(e.target.value)}
                  className="w-full sm:w-1/3 px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs outline-none focus:ring-1 focus:ring-emerald-400"
                />
                <div className="flex gap-2 w-full sm:flex-1">
                  <input
                    type="tel"
                    placeholder="10-digit mobile (e.g. 9893518332)"
                    value={singlePhoneInput}
                    onChange={(e) => setSinglePhoneInput(e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-white text-xs font-mono outline-none focus:ring-1 focus:ring-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddSingleManual}
                    disabled={!singlePhoneInput.trim()}
                    className="px-4 py-2 bg-gray-900 text-white rounded-xl font-bold text-xs hover:bg-black disabled:opacity-30 shrink-0 cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              </div>
            </div>

            {/* Template Presets - Separated into Utility vs Marketing vs Custom */}
            <div className="space-y-2.5 p-3.5 bg-gray-50/80 rounded-2xl border border-gray-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-gray-800 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-rose-600" />
                  <span>Select Template Category &amp; Preset</span>
                </label>
                <span className="text-[10px] text-gray-500">
                  {templateCategory === "Utility"
                    ? "Transactional: Booking & Payment updates"
                    : templateCategory === "Marketing"
                    ? "Promotional: Offers, Wishes & Campaigns"
                    : "Free-form custom message"}
                </span>
              </div>

              {/* Category Switcher */}
              <div className="grid grid-cols-3 gap-1.5 bg-gray-200/70 p-1 rounded-xl">
                {(
                  [
                    { id: "Utility", label: "🛡️ Utility", activeClass: "bg-indigo-600 text-white shadow-xs" },
                    { id: "Marketing", label: "📣 Marketing", activeClass: "bg-rose-600 text-white shadow-xs" },
                    { id: "Custom", label: "✍️ Custom", activeClass: "bg-gray-800 text-white shadow-xs" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setTemplateCategory(cat.id);
                      const firstInCat = PRESET_TEMPLATES.find((t) => t.category === cat.id);
                      if (firstInCat) handleSelectTemplate(firstInCat);
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      templateCategory === cat.id
                        ? cat.activeClass
                        : "text-gray-600 hover:text-gray-900 hover:bg-white/60"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Filtered Templates in Active Category */}
              {channel === "PayPerWA-API" && (
                <div className="p-2.5 bg-white rounded-xl border border-orange-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[11px] text-orange-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Approved PayPerWA WhatsApp Templates ({templateCategory})</span>
                    </span>
                    <button
                      type="button"
                      onClick={fetchSyncedPayPerWaTemplates}
                      disabled={loadingPayPerWaTemplates || !isPayPerWaConfigured}
                      className="px-2 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 font-bold text-[10px] flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingPayPerWaTemplates ? "animate-spin" : ""}`} />
                      <span>{loadingPayPerWaTemplates ? "Syncing..." : "Sync from PayPerWA"}</span>
                    </button>
                  </div>

                  {!isPayPerWaConfigured ? (
                    <p className="text-[10px] text-amber-700">
                      Add your PayPerWA API Key in <strong>API Config</strong> to auto-load your verified Utility &amp; Marketing templates.
                    </p>
                  ) : payPerWaTemplatesError ? (
                    <p className="text-[10px] text-red-600">{payPerWaTemplatesError}</p>
                  ) : (() => {
                    const approvedInCat = syncedPayPerWaTemplates.filter(
                      (t) =>
                        t.approvalStatus === "approved" &&
                        (templateCategory === "Custom" || t.category === templateCategory)
                    );
                    const pendingOrOther = syncedPayPerWaTemplates.filter(
                      (t) =>
                        t.approvalStatus !== "approved" &&
                        (templateCategory === "Custom" || t.category === templateCategory)
                    );

                    if (loadingPayPerWaTemplates && syncedPayPerWaTemplates.length === 0) {
                      return <p className="text-[10px] text-gray-500">Fetching verified templates from PayPerWA...</p>;
                    }

                    return (
                      <div className="space-y-2">
                        {approvedInCat.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {approvedInCat.map((tpl) => (
                              <button
                                key={tpl.sid}
                                type="button"
                                onClick={() => {
                                  setSelectedTemplateId(tpl.sid);
                                  setPayPerWaTemplateName(tpl.name);
                                  setTemplateCategory(tpl.category);
                                  setMessageText((tpl.body || "").replace(/\{\{1\}\}/g, "{{name}}"));
                                  setMessageType(tpl.category === "Utility" ? "Booking-Confirmation" : "Greeting");
                                  setSelectedTemplateMedia(
                                    tpl.headerType
                                      ? { type: tpl.headerType, url: tpl.headerMediaUrl || "", text: tpl.headerText || "" }
                                      : null
                                  );
                                }}
                                className={`px-2.5 py-1.5 rounded-xl border text-left text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                                  payPerWaTemplateName === tpl.name
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-400"
                                    : "border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 text-gray-800"
                                }`}
                              >
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                <span>{tpl.name}</span>
                                {tpl.headerType === "image" && <span className="text-[9px] px-1 py-0.5 rounded bg-sky-100 text-sky-700 font-bold">IMG</span>}
                                {tpl.headerType === "video" && <span className="text-[9px] px-1 py-0.5 rounded bg-purple-100 text-purple-700 font-bold">VID</span>}
                                {tpl.headerType === "document" && <span className="text-[9px] px-1 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">DOC</span>}
                                <span className="text-[9px] font-mono text-gray-500">({tpl.language})</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[10px] text-gray-500 italic">
                            No verified <strong>{templateCategory}</strong> templates found on PayPerWA yet.
                          </p>
                        )}

                        {pendingOrOther.length > 0 && (
                          <div className="pt-1 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-gray-400 font-semibold">Pending / Other:</span>
                            {pendingOrOther.map((tpl) => (
                              <span
                                key={tpl.sid}
                                title={tpl.rejectionReason || `Status: ${tpl.approvalStatus}`}
                                className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium"
                              >
                                {tpl.name} ({tpl.approvalStatus})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              {channel === "Twilio-API" && (
                <div className="p-2.5 bg-white rounded-xl border border-purple-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[11px] text-purple-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Approved Twilio WhatsApp Templates ({templateCategory})</span>
                    </span>
                    <button
                      type="button"
                      onClick={fetchSyncedTwilioTemplates}
                      disabled={loadingTemplates || !isTwilioConfigured}
                      className="px-2 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[10px] flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingTemplates ? "animate-spin" : ""}`} />
                      <span>{loadingTemplates ? "Syncing..." : "Sync from Twilio"}</span>
                    </button>
                  </div>

                  {!isTwilioConfigured ? (
                    <p className="text-[10px] text-amber-700">
                      Add your Twilio Account SID &amp; Auth Token in <strong>API Config</strong> to auto-load your approved WhatsApp templates.
                    </p>
                  ) : templatesError ? (
                    <p className="text-[10px] text-red-600">{templatesError}</p>
                  ) : (() => {
                    const approvedInCat = syncedTemplates.filter(
                      (t) =>
                        t.approvalStatus === "approved" &&
                        (templateCategory === "Custom" || t.category === templateCategory)
                    );
                    const pendingOrOther = syncedTemplates.filter(
                      (t) =>
                        t.approvalStatus !== "approved" &&
                        (templateCategory === "Custom" || t.category === templateCategory)
                    );

                    if (loadingTemplates && syncedTemplates.length === 0) {
                      return <p className="text-[10px] text-gray-500">Fetching approved templates from Twilio...</p>;
                    }

                    return (
                      <div className="space-y-2">
                        {approvedInCat.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {approvedInCat.map((tpl) => (
                              <button
                                key={tpl.sid}
                                type="button"
                                onClick={() => {
                                  setSelectedTemplateId(tpl.sid);
                                  setTwilioContentSid(tpl.sid);
                                  setTemplateCategory(tpl.category);
                                  setMessageText((tpl.body || "").replace(/\{\{1\}\}/g, "{{name}}"));
                                  setMessageType(tpl.category === "Utility" ? "Booking-Confirmation" : "Greeting");
                                  setSelectedTemplateMedia(
                                    tpl.headerType
                                      ? { type: tpl.headerType, url: tpl.headerMediaUrl || "", text: tpl.headerText || "" }
                                      : null
                                  );
                                }}
                                className={`px-2.5 py-1.5 rounded-xl border text-left text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                                  twilioContentSid === tpl.sid
                                    ? "border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-400"
                                    : "border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 text-gray-800"
                                }`}
                              >
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                <span>{tpl.name}</span>
                                {tpl.headerType === "image" && <span className="text-[9px] px-1 py-0.5 rounded bg-sky-100 text-sky-700 font-bold">IMG</span>}
                                {tpl.headerType === "video" && <span className="text-[9px] px-1 py-0.5 rounded bg-purple-100 text-purple-700 font-bold">VID</span>}
                                {tpl.headerType === "document" && <span className="text-[9px] px-1 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">DOC</span>}
                                <span className="text-[9px] font-mono text-gray-500">({tpl.language})</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[10px] text-gray-500 italic">
                            No approved <strong>{templateCategory}</strong> templates found on Twilio yet.
                          </p>
                        )}

                        {pendingOrOther.length > 0 && (
                          <div className="pt-1 border-t border-gray-100 flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] text-gray-400 font-semibold">Pending / Other:</span>
                            {pendingOrOther.map((tpl) => (
                              <span
                                key={tpl.sid}
                                title={tpl.rejectionReason || `Status: ${tpl.approvalStatus}`}
                                className="px-2 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-medium"
                              >
                                {tpl.name} ({tpl.approvalStatus})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="space-y-1">
                {channel === "Twilio-API" && (
                  <span className="text-[10px] text-gray-400 font-semibold block">
                    Local Draft Presets (for Sandbox / 24h free-form):
                  </span>
                )}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {PRESET_TEMPLATES.filter((t) => t.category === templateCategory).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        handleSelectTemplate(tpl);
                        setTwilioContentSid("");
                        setPayPerWaTemplateName("");
                        setSelectedTemplateMedia(null);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-all cursor-pointer ${
                        selectedTemplateId === tpl.id && !twilioContentSid
                          ? templateCategory === "Utility"
                            ? "border-indigo-500 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-300"
                            : templateCategory === "Marketing"
                            ? "border-rose-500 bg-rose-50 text-rose-800 ring-1 ring-rose-300"
                            : "border-gray-500 bg-white text-gray-900 ring-1 ring-gray-300"
                          : "border-gray-200 bg-white hover:bg-gray-100 text-gray-700"
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional PayPerWA Template Name when PayPerWA-API is selected */}
              {channel === "PayPerWA-API" && (
                <div className="pt-2 border-t border-gray-200/80">
                  <label className="block font-bold text-gray-700 mb-1 flex items-center justify-between text-[11px]">
                    <span>PayPerWA Approved Template Name (Optional)</span>
                    <span className="text-[10px] text-orange-600 font-normal">From PayPerWA Dashboard</span>
                  </label>
                  <input
                    type="text"
                    value={payPerWaTemplateName}
                    onChange={(e) => setPayPerWaTemplateName(e.target.value)}
                    placeholder="e.g. riwaj_booking_confirm (leave blank for free-form 24h text)"
                    className="w-full px-3 py-2 border border-orange-200 rounded-xl bg-white focus:ring-1 focus:ring-orange-500 font-mono text-[11px] outline-none"
                  />
                </div>
              )}

              {/* Optional Twilio Content Template SID when Twilio-API is selected */}
              {channel === "Twilio-API" && (
                <div className="pt-2 border-t border-gray-200/80">
                  <label className="block font-bold text-gray-700 mb-1 flex items-center justify-between text-[11px]">
                    <span>Twilio Content Template SID (Optional — for pre-approved templates)</span>
                    <span className="text-[10px] text-purple-600 font-normal">Starts with HX...</span>
                  </label>
                  <input
                    type="text"
                    value={twilioContentSid}
                    onChange={(e) => setTwilioContentSid(e.target.value)}
                    placeholder="Leave blank for Sandbox / 24h free-form text, or paste HXxxxxxxxxxxxxxxxx"
                    className="w-full px-3 py-2 border border-purple-200 rounded-xl bg-white focus:ring-1 focus:ring-purple-500 font-mono text-[11px] outline-none"
                  />
                </div>
              )}
            </div>

            {/* Message Textarea */}
            {(() => {
              const isApprovedTemplateLocked =
                (channel === "PayPerWA-API" && Boolean(payPerWaTemplateName.trim())) ||
                (channel === "Twilio-API" && Boolean(twilioContentSid.trim()));

              return (
                <div>
                  <label className="block font-bold text-gray-800 mb-1 flex flex-wrap items-center justify-between gap-1">
                    <span className="flex items-center gap-1.5">
                      <span>Message Content</span>
                      {isApprovedTemplateLocked && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                          Verified Provider Template (Read-Only)
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-rose-600 font-semibold">
                      {isApprovedTemplateLocked
                        ? "Exact approved text will be sent"
                        : "Placeholders supported: {{name}}, {{phone}}"}
                    </span>
                  </label>
                  <textarea
                    rows={6}
                    readOnly={isApprovedTemplateLocked}
                    value={messageText}
                    onChange={(e) => {
                      if (!isApprovedTemplateLocked) setMessageText(e.target.value);
                    }}
                    placeholder="Write message text here..."
                    className={`w-full p-3 border rounded-2xl outline-none font-sans leading-relaxed text-xs ${
                      isApprovedTemplateLocked
                        ? "border-emerald-200 bg-emerald-50/30 text-gray-700 cursor-not-allowed"
                        : "border-gray-200 bg-white focus:ring-1 focus:ring-emerald-500"
                    }`}
                  />
                </div>
              );
            })()}

            {/* Submit Dispatch Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={sending || recipients.length === 0}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold text-sm shadow-md shadow-emerald-200 hover:opacity-95 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                {sending ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Dispatching WhatsApp Messages...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>
                      Dispatch WhatsApp Broadcast ({recipients.length} Recipient
                      {recipients.length > 1 ? "s" : ""})
                    </span>
                  </>
                )}
              </button>

              {sendResultSummary && (
                <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{sendResultSummary} Check Message History tab for delivery logs.</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Live Simulated WhatsApp Chat Preview (5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#0b141a] rounded-3xl p-4 shadow-xl border border-gray-800 text-white">
              {/* WhatsApp Mock Top Header */}
              <div className="flex items-center gap-3 pb-3 border-b border-gray-800">
                <div className="w-9 h-9 rounded-full bg-rose-600 flex items-center justify-center font-bold text-sm">
                  R
                </div>
                <div>
                  <h4 className="font-bold text-xs">RIWAJ Events Official</h4>
                  <span className="text-[10px] text-emerald-400">Online • Verified Business</span>
                </div>
              </div>

              {/* Chat Bubble Container */}
              <div className="py-6 px-2 min-h-[280px] bg-[#0c1317] rounded-2xl mt-3 flex flex-col justify-end">
                <div className="max-w-[90%] self-end bg-[#005c4b] text-white p-2.5 rounded-2xl rounded-tr-xs text-xs shadow-md space-y-1.5">
                  {/* Template Media / Header Preview (Image, Video, Document, Text Header) */}
                  {selectedTemplateMedia?.type === "image" && (
                    selectedTemplateMedia.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selectedTemplateMedia.url}
                        alt="Template header media"
                        className="w-full max-h-52 object-cover rounded-xl bg-black/30"
                      />
                    ) : (
                      <div className="w-full py-6 rounded-xl bg-black/25 border border-white/15 text-center text-[11px] text-emerald-100/90">
                        🖼️ Approved Image Header (attached by provider)
                      </div>
                    )
                  )}
                  {selectedTemplateMedia?.type === "video" && (
                    selectedTemplateMedia.url ? (
                      <video
                        src={selectedTemplateMedia.url}
                        controls
                        className="w-full max-h-52 rounded-xl bg-black"
                      />
                    ) : (
                      <div className="w-full py-6 rounded-xl bg-black/25 border border-white/15 text-center text-[11px] text-emerald-100/90">
                        🎥 Approved Video Header (attached by provider)
                      </div>
                    )
                  )}
                  {selectedTemplateMedia?.type === "document" && (
                    <div className="p-2.5 rounded-xl bg-black/25 border border-white/15 flex items-center gap-2 text-[11px] text-emerald-100">
                      <FileText className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {selectedTemplateMedia.url ? "Approved Document Attachment" : "📄 Approved Document Header"}
                      </span>
                    </div>
                  )}
                  {selectedTemplateMedia?.type === "text" && selectedTemplateMedia.text && (
                    <p className="font-bold text-[12px] text-white leading-snug">
                      {selectedTemplateMedia.text}
                    </p>
                  )}

                  <p className="whitespace-pre-line leading-relaxed font-sans">
                    {messageText
                      .replace(
                        /\{\{name\}\}/gi,
                        (recipients[0]?.name || "Rajesh Singh").trim().replace(/\s+ji\.?$/i, "").trim()
                      )
                      .replace(/\{\{phone\}\}/gi, recipients[0]?.phone || "919893518332")}
                  </p>
                  <div className="flex items-center justify-end gap-1 text-[10px] text-emerald-200/80 pt-1">
                    <span>{new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                </div>
              </div>
            </div>

            {/* Helpful Guide Card */}
            <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl text-xs space-y-1.5 text-gray-700">
              <span className="font-bold text-amber-900 flex items-center gap-1.5 text-[11px]">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Zero Cost & Ban-Free Tips:</span>
              </span>
              <p className="text-[11px] leading-relaxed">
                • <strong>Meta Cloud API</strong> gives 1,000 free conversations every month, ideal for festival greetings and bulk booking notices.
              </p>
              <p className="text-[11px] leading-relaxed">
                • For daily 1-on-1 client followups, use <strong>Direct WhatsApp Web</strong> (100% Free, opens instant chat with zero API consumption).
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 2: MESSAGE HISTORY & AUDIT LOGS ── */}
      {activeSubTab === "history" && (
        <div className="space-y-4">
          {/* History Search & Filters */}
          <div className="bg-white p-3.5 rounded-2xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row gap-3 text-xs">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search logs by recipient name, phone, message content, admin..."
                className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none"
              />
            </div>

            <div className="w-full sm:w-40">
              <select
                value={historyChannelFilter}
                onChange={(e) => setHistoryChannelFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none text-xs"
              >
                <option value="all">All Channels</option>
                <option value="Twilio-API">Twilio API</option>
                <option value="PayPerWA-API">PayPerWA API</option>
                <option value="Meta-Cloud-API">Meta Cloud API</option>
                <option value="WhatsApp-Web-Direct">WhatsApp Web Direct</option>
              </select>
            </div>

            <div className="w-full sm:w-40">
              <select
                value={historyCategoryFilter}
                onChange={(e) => setHistoryCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none text-xs"
              >
                <option value="all">All Categories</option>
                <option value="Utility">Utility Templates</option>
                <option value="Marketing">Marketing Templates</option>
                <option value="Custom">Custom</option>
              </select>
            </div>

            <div className="w-full sm:w-36">
              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="Sent">Sent</option>
                <option value="Delivered">Delivered</option>
                <option value="Read">Read</option>
                <option value="Failed">Failed</option>
              </select>
            </div>
          </div>

          {/* Immutable Logs Table */}
          <div className="bg-white rounded-3xl border border-gray-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 border-b border-gray-200 text-gray-500 font-bold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4">Category / Type</th>
                    <th className="py-3 px-4">Message Preview</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Admin</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {filteredLogs.map((log) => {
                    const timeStr = new Date(log.sentAt).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    });

                    return (
                      <tr key={log._id} className="hover:bg-gray-50/60 transition-colors">
                        <td className="py-3 px-4 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                          {timeStr}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-gray-900 block">{log.recipientName}</span>
                          <span className="font-mono text-[11px] text-gray-500">{log.recipientPhone}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              log.channel === "Twilio-API"
                                ? "bg-purple-50 text-purple-700 border border-purple-200"
                                : log.channel === "PayPerWA-API"
                                ? "bg-orange-50 text-orange-700 border border-orange-200"
                                : log.channel === "Meta-Cloud-API"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-blue-50 text-blue-700 border border-blue-200"
                            }`}
                          >
                            {log.channel === "Twilio-API"
                              ? "Twilio API"
                              : log.channel === "PayPerWA-API"
                              ? "PayPerWA"
                              : log.channel === "Meta-Cloud-API"
                              ? "Meta Cloud"
                              : "Web Direct"}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-[11px]">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`inline-block w-fit px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                log.templateCategory === "Utility"
                                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  : log.templateCategory === "Marketing"
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {log.templateCategory || "Custom"}
                            </span>
                            <span className="text-gray-500 text-[10px]">{log.messageType}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs truncate text-gray-600">
                          {log.messageText}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              log.status === "Sent" || log.status === "Delivered" || log.status === "Read"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-gray-500 text-[11px]">
                          {log.sentByAdminName}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setViewLogDetail(log)}
                            className="p-1.5 text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-lg"
                            title="View full message details"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredLogs.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-gray-400">
                        <MessageSquare className="w-8 h-8 mx-auto mb-1 text-gray-300" />
                        No message history logs found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 3: WHATSAPP API CONFIGURATION (TWILIO & META SEPARATED) ── */}
      {activeSubTab === "api_config" && (
        <div className="space-y-5 text-xs">
          {/* Provider Switcher */}
          <div className="bg-white p-2 rounded-2xl border border-gray-200 shadow-2xs flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => {
                setApiProviderTab("twilio");
                setTestResult(null);
              }}
              className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                apiProviderTab === "twilio"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "bg-gray-50 text-gray-700 hover:bg-purple-50"
              }`}
            >
              <span>🟣 Twilio WhatsApp API</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  isTwilioConfigured
                    ? apiProviderTab === "twilio"
                      ? "bg-white/20 text-white"
                      : "bg-purple-100 text-purple-800"
                    : apiProviderTab === "twilio"
                    ? "bg-amber-400 text-gray-900"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {isTwilioConfigured ? "Ready" : "Setup"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setApiProviderTab("payperwa");
                setTestResult(null);
              }}
              className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                apiProviderTab === "payperwa"
                  ? "bg-orange-600 text-white shadow-sm"
                  : "bg-gray-50 text-gray-700 hover:bg-orange-50"
              }`}
            >
              <span>🟠 PayPerWA API</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  isPayPerWaConfigured
                    ? apiProviderTab === "payperwa"
                      ? "bg-white/20 text-white"
                      : "bg-orange-100 text-orange-800"
                    : apiProviderTab === "payperwa"
                    ? "bg-amber-400 text-gray-900"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {isPayPerWaConfigured ? "Ready" : "Setup"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setApiProviderTab("meta");
                setTestResult(null);
              }}
              className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                apiProviderTab === "meta"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-gray-50 text-gray-700 hover:bg-emerald-50"
              }`}
            >
              <span>🟢 Meta Cloud API</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] ${
                  isApiConfigured
                    ? apiProviderTab === "meta"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-100 text-emerald-800"
                    : apiProviderTab === "meta"
                    ? "bg-amber-400 text-gray-900"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {isApiConfigured ? "Ready" : "Setup"}
              </span>
            </button>
          </div>

          {/* ── TWILIO API CONFIG PANEL ── */}
          {apiProviderTab === "twilio" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Twilio Credentials Form (7 Cols) */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl border border-purple-200 shadow-2xs space-y-4 sm:space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                      <span className="p-2 rounded-xl bg-purple-50 text-purple-600">
                        <Key className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="font-bold text-gray-900 text-sm font-serif">
                          Twilio WhatsApp API Credentials
                        </h3>
                        <p className="text-[11px] text-gray-500">
                          Stored separately in MongoDB database. No .env variables or server restart needed.
                        </p>
                      </div>
                    </div>
                    {isTwilioConfigured ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3 text-purple-600" />
                        <span>Configured</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                        <span>Needs Setup</span>
                      </span>
                    )}
                  </div>

                  {twilioSaveSuccessMsg && (
                    <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl text-purple-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0" />
                      <span>{twilioSaveSuccessMsg}</span>
                    </div>
                  )}

                  {twilioSaveErrorMsg && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-red-800 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>{twilioSaveErrorMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleSaveTwilioConfig} className="space-y-4">
                    {/* 1. Twilio Account SID */}
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                        <span>Twilio Account SID *</span>
                        <span className="text-[10px] text-gray-400 font-normal">Starts with AC...</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={twilioAccountSid}
                        onChange={(e) => setTwilioAccountSid(e.target.value)}
                        placeholder="e.g. ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-purple-500 font-mono text-xs outline-none"
                      />
                    </div>

                    {/* 2. Twilio Auth Token */}
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                        <span>Twilio Auth Token *</span>
                        <button
                          type="button"
                          onClick={() => setShowTwilioToken(!showTwilioToken)}
                          className="text-[10px] text-purple-600 hover:text-purple-700 font-semibold flex items-center gap-1"
                        >
                          {showTwilioToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{showTwilioToken ? "Hide" : "Show"}</span>
                        </button>
                      </label>
                      <input
                        type={showTwilioToken ? "text" : "password"}
                        required
                        value={twilioAuthToken}
                        onChange={(e) => setTwilioAuthToken(e.target.value)}
                        placeholder="Enter Twilio Auth Token"
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-purple-500 font-mono text-xs outline-none"
                      />
                    </div>

                    {/* 3. Twilio WhatsApp Sender Number */}
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                        <span>Twilio WhatsApp Sender Number *</span>
                        <span className="text-[10px] text-gray-400 font-normal">Sandbox or Approved Number</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={twilioWhatsAppNumber}
                        onChange={(e) => setTwilioWhatsAppNumber(e.target.value)}
                        placeholder="e.g. whatsapp:+14155238886 or +919893518332"
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-purple-500 font-mono text-xs outline-none"
                      />
                      <p className="text-[10px] text-gray-500 mt-1">
                        For Twilio Sandbox testing, enter <code>whatsapp:+14155238886</code>. For production, enter your approved WhatsApp Sender number.
                      </p>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={savingTwilioConfig}
                        className="w-full py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-700 hover:opacity-95 text-white font-bold text-xs shadow-md shadow-purple-200 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {savingTwilioConfig ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Saving Twilio Credentials in Database...</span>
                          </>
                        ) : (
                          <>
                            <CheckCheck className="w-4 h-4" />
                            <span>Save Twilio WhatsApp Configuration</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Test Twilio Connection Card */}
                <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-purple-50 text-purple-600">
                      <Send className="w-4 h-4" />
                    </span>
                    <div>
                      <h4 className="font-bold text-gray-900 text-xs">
                        Test Live Twilio WhatsApp Connection
                      </h4>
                      <p className="text-[10px] text-gray-500">
                        Send a test ping using your saved Twilio credentials in MongoDB.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={(e) => handleTestApiConnection(e, "twilio")} className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={testPhoneNumber}
                        onChange={(e) => setTestPhoneNumber(e.target.value)}
                        placeholder="Enter 10-digit WhatsApp number (e.g. 9893518332)"
                        className="w-full sm:flex-1 px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none font-mono text-xs"
                      />
                      <button
                        type="submit"
                        disabled={testingConnection || !isTwilioConfigured}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all shrink-0 cursor-pointer"
                      >
                        {testingConnection ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Testing...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>Send Twilio Test</span>
                          </>
                        )}
                      </button>
                    </div>

                    {!isTwilioConfigured && (
                      <p className="text-[10px] text-amber-600 italic">
                        * Please fill and save Twilio Account SID, Auth Token &amp; Sender Number above first.
                      </p>
                    )}

                    {testResult && (
                      <div
                        className={`p-3 rounded-2xl border text-xs font-semibold flex items-start gap-2 ${
                          testResult.success
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-red-50 border-red-200 text-red-800"
                        }`}
                      >
                        {testResult.success ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        )}
                        <span className="whitespace-pre-line leading-relaxed">{testResult.message}</span>
                      </div>
                    )}
                  </form>
                </div>
              </div>

              {/* Right Column: Twilio Status & Guide (5 Cols) */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-gradient-to-br from-gray-900 to-[#140b24] text-white p-5 rounded-3xl border border-purple-900/60 shadow-xl space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-gray-400 font-bold">
                      Twilio Connection Status
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isTwilioConfigured
                          ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      }`}
                    >
                      {isTwilioConfigured ? "🟣 Active & Ready" : "⚠️ Incomplete Keys"}
                    </span>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-gray-800">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Storage Layer:</span>
                      <span className="text-purple-300 font-mono font-semibold">MongoDB (No .env)</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Account SID:</span>
                      <span className="font-mono text-gray-200">
                        {twilioAccountSid ? `${twilioAccountSid.slice(0, 4)}••••${twilioAccountSid.slice(-4)}` : "Not set"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Auth Token:</span>
                      <span className="font-mono text-gray-200">
                        {twilioAuthToken ? "•••••••••••• (Saved)" : "Not set"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Sender Number:</span>
                      <span className="font-mono text-gray-200">
                        {twilioWhatsAppNumber || "Not set"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-purple-50/80 border border-purple-200 rounded-3xl p-5 space-y-3 text-gray-800">
                  <div className="flex items-center gap-2 text-purple-900 font-bold text-xs">
                    <HelpCircle className="w-4 h-4 text-purple-700" />
                    <span>How to Setup Twilio WhatsApp API in 4 Steps</span>
                  </div>
                  <ol className="space-y-2 text-[11px] text-gray-700 list-decimal pl-4 leading-relaxed">
                    <li>
                      Log in to{" "}
                      <a
                        href="https://console.twilio.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-purple-900 underline inline-flex items-center gap-0.5"
                      >
                        <span>console.twilio.com</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>{" "}
                      and copy your <strong>Account SID</strong> and <strong>Auth Token</strong> from the dashboard.
                    </li>
                    <li>
                      Go to <strong>Messaging &gt; Try it out &gt; Send a WhatsApp message</strong> (Sandbox) or <strong>Senders &gt; WhatsApp Senders</strong>.
                    </li>
                    <li>
                      Copy your Twilio WhatsApp number (e.g. <code>whatsapp:+14155238886</code>) and paste all 3 values on the left.
                    </li>
                    <li>
                      Click <strong>Save Twilio WhatsApp Configuration</strong> — everything is saved in MongoDB with zero <code>.env</code> edits.
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* ── PAYPERWA API CONFIG PANEL ── */}
          {apiProviderTab === "payperwa" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: PayPerWA Credentials Form (7 Cols) */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-white p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl border border-orange-200 shadow-2xs space-y-4 sm:space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                      <span className="p-2 rounded-xl bg-orange-50 text-orange-600">
                        <Key className="w-4 h-4" />
                      </span>
                      <div>
                        <h3 className="font-bold text-gray-900 text-sm font-serif">
                          PayPerWA API Credentials
                        </h3>
                        <p className="text-[11px] text-gray-500">
                          Stored separately in MongoDB database. No .env variables or server restart needed.
                        </p>
                      </div>
                    </div>
                    {isPayPerWaConfigured ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3 text-orange-600" />
                        <span>Configured</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3 text-amber-600" />
                        <span>Needs Setup</span>
                      </span>
                    )}
                  </div>

                  {payPerWaSaveSuccessMsg && (
                    <div className="p-3 bg-orange-50 border border-orange-200 rounded-2xl text-orange-800 text-xs font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-orange-600 shrink-0" />
                      <span>{payPerWaSaveSuccessMsg}</span>
                    </div>
                  )}

                  {payPerWaSaveErrorMsg && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-red-800 text-xs font-semibold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>{payPerWaSaveErrorMsg}</span>
                    </div>
                  )}

                  <form onSubmit={handleSavePayPerWaConfig} className="space-y-4">
                    {/* 1. API Key */}
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                        <span>PayPerWA API Key *</span>
                        <button
                          type="button"
                          onClick={() => setShowPayPerWaKey(!showPayPerWaKey)}
                          className="text-[10px] text-orange-600 hover:text-orange-700 font-semibold flex items-center gap-1"
                        >
                          {showPayPerWaKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{showPayPerWaKey ? "Hide" : "Show"}</span>
                        </button>
                      </label>
                      <input
                        type={showPayPerWaKey ? "text" : "password"}
                        required
                        value={payPerWaApiKey}
                        onChange={(e) => setPayPerWaApiKey(e.target.value)}
                        placeholder="e.g. ppw_live_sk_..."
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-orange-500 font-mono text-xs outline-none"
                      />
                    </div>

                    {/* 2. Channel ID (Optional) */}
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                        <span>PayPerWA Channel ID (Optional)</span>
                        <span className="text-[10px] text-gray-400 font-normal">X-Channel-Id header</span>
                      </label>
                      <input
                        type="text"
                        value={payPerWaChannelId}
                        onChange={(e) => setPayPerWaChannelId(e.target.value)}
                        placeholder="Leave blank if using a single WhatsApp number"
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-orange-500 font-mono text-xs outline-none"
                      />
                    </div>

                    {/* 3. Base URL */}
                    <div>
                      <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                        <span>PayPerWA API Base URL</span>
                        <span className="text-[10px] text-gray-400 font-normal">Default provided</span>
                      </label>
                      <input
                        type="text"
                        value={payPerWaBaseUrl}
                        onChange={(e) => setPayPerWaBaseUrl(e.target.value)}
                        placeholder="https://payperwa.com/api/v1"
                        className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-orange-500 font-mono text-xs outline-none"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={savingPayPerWaConfig}
                        className="w-full py-3 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-600 hover:opacity-95 text-white font-bold text-xs shadow-md shadow-orange-200 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {savingPayPerWaConfig ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Saving PayPerWA Credentials in Database...</span>
                          </>
                        ) : (
                          <>
                            <CheckCheck className="w-4 h-4" />
                            <span>Save PayPerWA Configuration</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Test PayPerWA Connection Card */}
                <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-xl bg-orange-50 text-orange-600">
                      <Send className="w-4 h-4" />
                    </span>
                    <div>
                      <h4 className="font-bold text-gray-900 text-xs">
                        Test Live PayPerWA Connection
                      </h4>
                      <p className="text-[10px] text-gray-500">
                        Send a test message using your saved PayPerWA API Key in MongoDB.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={(e) => handleTestApiConnection(e, "payperwa")} className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        value={testPhoneNumber}
                        onChange={(e) => setTestPhoneNumber(e.target.value)}
                        placeholder="Enter 10-digit WhatsApp number (e.g. 9893518332)"
                        className="w-full sm:flex-1 px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none font-mono text-xs"
                      />
                      <button
                        type="submit"
                        disabled={testingConnection || !isPayPerWaConfigured}
                        className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all shrink-0 cursor-pointer"
                      >
                        {testingConnection ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Testing...</span>
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" />
                            <span>Send PayPerWA Test</span>
                          </>
                        )}
                      </button>
                    </div>

                    {!isPayPerWaConfigured && (
                      <p className="text-[10px] text-amber-600 italic">
                        * Please fill and save your PayPerWA API Key above first.
                      </p>
                    )}

                    {testResult && (
                      <div
                        className={`p-3 rounded-2xl border text-xs font-semibold flex items-start gap-2 ${
                          testResult.success
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-red-50 border-red-200 text-red-800"
                        }`}
                      >
                        {testResult.success ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        )}
                        <span className="whitespace-pre-line leading-relaxed">{testResult.message}</span>
                      </div>
                    )}
                  </form>
                </div>
              </div>

              {/* Right Column: PayPerWA Status & Setup Guide (5 Cols) */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-gradient-to-br from-gray-900 to-[#24130b] text-white p-5 rounded-3xl border border-orange-900/60 shadow-xl space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-gray-400 font-bold">
                      PayPerWA Connection Status
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        isPayPerWaConfigured
                          ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      }`}
                    >
                      {isPayPerWaConfigured ? "🟠 Active & Ready" : "⚠️ Incomplete Keys"}
                    </span>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-gray-800">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Storage Layer:</span>
                      <span className="text-orange-300 font-mono font-semibold">MongoDB (No .env)</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">API Key:</span>
                      <span className="font-mono text-gray-200">
                        {payPerWaApiKey ? "•••••••••••• (Saved)" : "Not set"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Channel ID:</span>
                      <span className="font-mono text-gray-200">
                        {payPerWaChannelId || "Default"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">Base URL:</span>
                      <span className="font-mono text-gray-200 truncate max-w-[180px]">
                        {payPerWaBaseUrl || "https://payperwa.com/api/v1"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-orange-50/80 border border-orange-200 rounded-3xl p-5 space-y-3 text-gray-800">
                  <div className="flex items-center gap-2 text-orange-900 font-bold text-xs">
                    <HelpCircle className="w-4 h-4 text-orange-700" />
                    <span>How to Setup PayPerWA in 4 Steps</span>
                  </div>
                  <ol className="space-y-2 text-[11px] text-gray-700 list-decimal pl-4 leading-relaxed">
                    <li>
                      Log in to{" "}
                      <a
                        href="https://payperwa.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-orange-900 underline inline-flex items-center gap-0.5"
                      >
                        <span>payperwa.com</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>{" "}
                      and connect your WhatsApp Business number.
                    </li>
                    <li>
                      Go to <strong>Dashboard → API Keys / API Docs</strong> and copy your <strong>API Key</strong> (starts with <code>ppw_live_sk_...</code>).
                    </li>
                    <li>
                      If you use multiple numbers, also copy your <strong>Channel ID</strong> (optional).
                    </li>
                    <li>
                      Paste them on the left and click <strong>Save PayPerWA Configuration</strong> — saved directly in MongoDB with zero <code>.env</code> edits.
                    </li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* ── META CLOUD API CONFIG PANEL ── */}
          {apiProviderTab === "meta" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: API Credentials Form (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white p-3.5 sm:p-6 rounded-2xl sm:rounded-3xl border border-gray-200 shadow-2xs space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                    <Key className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm font-serif">
                      Meta WhatsApp Cloud API Credentials
                    </h3>
                    <p className="text-[11px] text-gray-500">
                      Keys are stored directly in your MongoDB database. No server restarts or .env edits needed.
                    </p>
                  </div>
                </div>
                {isApiConfigured ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Configured</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    <span>Needs Setup</span>
                  </span>
                )}
              </div>

              {saveSuccessMsg && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {saveErrorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-red-800 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{saveErrorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSaveApiConfig} className="space-y-4">
                {/* 1. Phone Number ID */}
                <div>
                  <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                    <span>WhatsApp Phone Number ID *</span>
                    <span className="text-[10px] text-gray-400 font-normal">From Meta API Setup</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={phoneNumberId}
                      onChange={(e) => setPhoneNumberId(e.target.value)}
                      placeholder="e.g. 104829182374921"
                      className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-emerald-500 font-mono text-xs outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1">
                    Meta Developers &gt; WhatsApp &gt; API Setup &gt; <strong>Phone number ID</strong> (not your display phone number).
                  </p>
                </div>

                {/* 2. Access Token */}
                <div>
                  <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                    <span>Meta Access Token (System User / Permanent) *</span>
                    <button
                      type="button"
                      onClick={() => setShowToken(!showToken)}
                      className="text-[10px] text-emerald-600 hover:text-emerald-700 font-semibold flex items-center gap-1"
                    >
                      {showToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      <span>{showToken ? "Hide" : "Show"}</span>
                    </button>
                  </label>
                  <div className="relative">
                    <input
                      type={showToken ? "text" : "password"}
                      required
                      value={accessToken}
                      onChange={(e) => setAccessToken(e.target.value)}
                      placeholder="e.g. EAAG..."
                      className="w-full px-3.5 py-2.5 pr-10 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-emerald-500 font-mono text-xs outline-none"
                    />
                  </div>
                  <p className="text-[10px] text-gray-500 mt-1">
                    Permanent System User Token (starts with <code>EAA...</code>) generated from Meta Business Manager with <code>whatsapp_business_messaging</code> permission.
                  </p>
                </div>

                {/* 3. WABA ID (Optional) */}
                <div>
                  <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                    <span>WhatsApp Business Account ID (WABA ID) (Optional)</span>
                    <span className="text-[10px] text-gray-400 font-normal">Optional</span>
                  </label>
                  <input
                    type="text"
                    value={businessAccountId}
                    onChange={(e) => setBusinessAccountId(e.target.value)}
                    placeholder="e.g. 109283746192834"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-emerald-500 font-mono text-xs outline-none"
                  />
                </div>

                {/* 4. Official Display WhatsApp Phone Number */}
                <div>
                  <label className="block font-bold text-gray-800 mb-1 flex items-center justify-between">
                    <span>Default Business Sender WhatsApp Number</span>
                    <span className="text-[10px] text-gray-400 font-normal">e.g. 919893518332</span>
                  </label>
                  <input
                    type="text"
                    value={officialPhone}
                    onChange={(e) => setOfficialPhone(e.target.value)}
                    placeholder="e.g. 9893518332"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-1 focus:ring-emerald-500 font-mono text-xs outline-none"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">
                    This phone number is also used on the website footer and floating chat button.
                  </p>
                </div>

                {/* Save Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:opacity-95 text-white font-bold text-xs shadow-md shadow-emerald-200 flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {savingConfig ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Saving API Credentials in Database...</span>
                      </>
                    ) : (
                      <>
                        <CheckCheck className="w-4 h-4" />
                        <span>Save WhatsApp API Configuration</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Test Connection Card */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200 shadow-2xs space-y-4">
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <Send className="w-4 h-4" />
                </span>
                <div>
                  <h4 className="font-bold text-gray-900 text-xs">
                    Test Live WhatsApp Connection
                  </h4>
                  <p className="text-[10px] text-gray-500">
                    Send an instant confirmation ping to verify if your saved API credentials work.
                  </p>
                </div>
              </div>

              <form onSubmit={handleTestApiConnection} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={testPhoneNumber}
                    onChange={(e) => setTestPhoneNumber(e.target.value)}
                    placeholder="Enter 10-digit WhatsApp number (e.g. 9893518332)"
                    className="w-full sm:flex-1 px-3.5 py-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white outline-none font-mono text-xs"
                  />
                  <button
                    type="submit"
                    disabled={testingConnection || !phoneNumberId || !accessToken}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 transition-all shrink-0 cursor-pointer"
                  >
                    {testingConnection ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Testing...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Test WhatsApp</span>
                      </>
                    )}
                  </button>
                </div>

                {(!phoneNumberId || !accessToken) && (
                  <p className="text-[10px] text-amber-600 italic">
                    * Please fill and save Phone Number ID &amp; Access Token above first before testing.
                  </p>
                )}

                {testResult && (
                  <div
                    className={`p-3 rounded-2xl border text-xs font-semibold flex items-start gap-2 ${
                      testResult.success
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-red-50 border-red-200 text-red-800"
                    }`}
                  >
                    {testResult.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <span className="whitespace-pre-line leading-relaxed">{testResult.message}</span>
                  </div>
                )}
              </form>
            </div>
          </div>

          {/* Right Column: Status & Setup Guide (5 Cols) */}
          <div className="lg:col-span-5 space-y-5">
            {/* Live Status Card */}
            <div className="bg-gradient-to-br from-gray-900 to-[#0b141a] text-white p-5 rounded-3xl border border-gray-800 shadow-xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-gray-400 font-bold">
                  Connection Status
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isApiConfigured
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  }`}
                >
                  {isApiConfigured ? "🟢 Active & Ready" : "⚠️ Incomplete Keys"}
                </span>
              </div>

              <div className="space-y-2 pt-1 border-t border-gray-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400">Storage Layer:</span>
                  <span className="text-emerald-300 font-mono font-semibold">MongoDB Database</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400">Phone Number ID:</span>
                  <span className="font-mono text-gray-200">
                    {phoneNumberId ? `${phoneNumberId.slice(0, 4)}••••${phoneNumberId.slice(-4)}` : "Not set"}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400">Access Token:</span>
                  <span className="font-mono text-gray-200">
                    {accessToken ? "•••••••••••• (Saved)" : "Not set"}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400">WABA ID:</span>
                  <span className="font-mono text-gray-200">
                    {businessAccountId || "Not set (optional)"}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-800 text-[11px] text-gray-300 leading-relaxed">
                💡 <strong>Dynamic Config:</strong> Values updated here take effect immediately for all broadcasts without touching <code>.env</code> files or restarting Next.js.
              </div>
            </div>

            {/* Step-by-Step Meta Guide */}
            <div className="bg-amber-50/80 border border-amber-200 rounded-3xl p-5 space-y-3 text-gray-800">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <HelpCircle className="w-4 h-4 text-amber-700" />
                <span>How to Get Meta WhatsApp Cloud API in 4 Steps</span>
              </div>

              <ol className="space-y-2.5 text-[11px] text-gray-700 list-decimal pl-4 leading-relaxed">
                <li>
                  Go to{" "}
                  <a
                    href="https://developers.facebook.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-amber-900 underline hover:text-black inline-flex items-center gap-0.5"
                  >
                    <span>developers.facebook.com</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>{" "}
                  and click <strong>My Apps &gt; Create App</strong> (choose <strong>Business</strong>).
                </li>
                <li>
                  In App Dashboard, add <strong>WhatsApp</strong> from the product list.
                </li>
                <li>
                  In sidebar, click <strong>WhatsApp &gt; API Setup</strong>:
                  <div className="mt-1 pl-2 border-l-2 border-amber-300 space-y-0.5 text-gray-600">
                    <div>• Copy the <strong>Phone number ID</strong></div>
                    <div>• Copy the <strong>Temporary Access Token</strong> (or create a permanent System User in Meta Business Settings)</div>
                  </div>
                </li>
                <li>
                  Paste both keys in the form on the left and click <strong>Save WhatsApp API Configuration</strong>.
                </li>
              </ol>

              <div className="pt-2 border-t border-amber-200/80 text-[10px] text-amber-900 leading-relaxed">
                📌 <strong>Zero Cost Benefit:</strong> Meta provides 1,000 free service conversation threads every calendar month.
              </div>
            </div>

            {/* Zero Cost Alternative Card */}
            <div className="bg-white border border-gray-200 rounded-3xl p-4 space-y-1.5 text-xs">
              <span className="font-bold text-gray-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>No API Token right now?</span>
              </span>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                You can switch back to the <strong>Compose &amp; Broadcast</strong> tab and select <strong>Direct WhatsApp Web (wa.me)</strong>. It requires zero API keys and works 100% free forever.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab("compose")}
                className="mt-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 underline block cursor-pointer"
              >
                Go to Compose &amp; Broadcast →
              </button>
            </div>
          </div>
        </div>
          )}
        </div>
      )}

      {/* ── View Log Details Modal ── */}
      {viewLogDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl relative animate-in zoom-in-95 duration-150 text-xs">
            <button
              onClick={() => setViewLogDetail(null)}
              className="absolute right-4 top-4 w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center text-gray-500"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            <h3 className="font-serif font-bold text-lg text-gray-900 mb-1">
              WhatsApp Message Audit Record
            </h3>
            <p className="text-gray-500 text-[11px] mb-3">
              Sent by {viewLogDetail.sentByAdminName} on{" "}
              {new Date(viewLogDetail.sentAt).toLocaleString()}
            </p>

            <div className="space-y-2.5 p-3.5 bg-gray-50 rounded-2xl border border-gray-200">
              <div className="flex justify-between">
                <span className="text-gray-500">Recipient:</span>
                <strong className="text-gray-900">
                  {viewLogDetail.recipientName} ({viewLogDetail.recipientPhone})
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Channel:</span>
                <strong className="text-gray-900">{viewLogDetail.channel}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Template Category:</span>
                <strong className="text-gray-900">{viewLogDetail.templateCategory || "Custom"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Status:</span>
                <span className="font-bold text-emerald-700">{viewLogDetail.status}</span>
              </div>
              {viewLogDetail.errorReason && (
                <div className="p-2 bg-red-50 border border-red-200 rounded-xl text-red-700 text-[11px]">
                  <strong>Error:</strong> {viewLogDetail.errorReason}
                </div>
              )}
            </div>

            <div className="mt-3">
              <label className="block font-bold text-gray-700 mb-1">Full Message Content:</label>
              <div className="p-3 bg-gray-100 rounded-xl whitespace-pre-line text-gray-800 leading-relaxed font-sans max-h-48 overflow-y-auto">
                {viewLogDetail.messageText}
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="button"
                onClick={() => setViewLogDetail(null)}
                className="px-4 py-2 bg-gray-900 text-white font-bold rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
