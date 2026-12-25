"use client";

import { createRoot, type Root } from "react-dom/client";
import BillDocument, { type BusinessInfo } from "./BillDocument";
import type { BillData } from "@/lib/billing";

const ROOT_CLASS = "riwaj-bill-print-root";
const HTML_CLASS = "riwaj-printing-bill";
const STYLE_ATTR = "data-riwaj-bill-print-style";

// Placed in document.head (never inside a display:none node) so mobile/tablet
// browsers & standalone PWAs reliably hide the rest of the screen during print.
const PRINT_CSS = `
.${ROOT_CLASS} { display: none; }
@media print {
  @page { size: A4 portrait; margin: 0; }
  html.${HTML_CLASS},
  html.${HTML_CLASS} body {
    width: 100% !important;
    min-width: 0 !important;
    max-width: none !important;
    height: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    background: #ffffff !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  html.${HTML_CLASS} body > *:not(.${ROOT_CLASS}) {
    display: none !important;
    visibility: hidden !important;
  }
  html.${HTML_CLASS} .${ROOT_CLASS} {
    display: block !important;
    visibility: visible !important;
    position: static !important;
    width: 100% !important;
    max-width: 210mm !important;
    margin: 0 auto !important;
    padding: 0 !important;
    overflow: visible !important;
    background: #ffffff !important;
  }
  html.${HTML_CLASS} .${ROOT_CLASS} * {
    visibility: visible !important;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
}`;

let activeCleanup: (() => void) | null = null;

function waitForImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll("img"));
  return Promise.all(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
      }
      if (typeof img.decode === "function") {
        await img.decode().catch(() => {});
      }
    })
  ).then(() => undefined);
}

function nextFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/**
 * Opens the browser's print dialog with just the bill. "Save as PDF" in that
 * dialog downloads it. Works reliably across mobile, tablet, PWA & desktop.
 */
export async function printBill(bill: BillData, business: BusinessInfo, draft = false) {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  // Clean up any previous print mount first.
  if (activeCleanup) {
    activeCleanup();
  }
  document.querySelectorAll(`.${ROOT_CLASS}`).forEach((el) => el.remove());
  document.querySelectorAll(`style[${STYLE_ATTR}]`).forEach((el) => el.remove());

  const style = document.createElement("style");
  style.setAttribute(STYLE_ATTR, "true");
  style.textContent = PRINT_CSS;
  document.head.appendChild(style);

  const container = document.createElement("div");
  container.className = ROOT_CLASS;
  document.body.appendChild(container);

  const root: Root = createRoot(container);
  root.render(<BillDocument bill={bill} business={business} draft={draft} />);

  // Activate isolated print mode on <html> before waiting for paint.
  document.documentElement.classList.add(HTML_CLASS);

  // Wait for React commit, layout frames, logo image decode, and fonts.
  await new Promise((resolve) => setTimeout(resolve, 100));
  await waitForImages(container);
  await document.fonts?.ready?.catch(() => {});
  await nextFrames();

  // The PDF file name comes from the page title.
  const previousTitle = document.title;
  const name = bill.customer.name.trim() || "Customer";
  document.title = `${draft || !bill.billNumber ? "RIWAJ Bill" : bill.billNumber} - ${name}`;

  let cleaned = false;
  let cleanupTimer: ReturnType<typeof setTimeout> | null = null;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (cleanupTimer) {
      clearTimeout(cleanupTimer);
      cleanupTimer = null;
    }
    window.removeEventListener("afterprint", onAfterPrint);
    document.documentElement.classList.remove(HTML_CLASS);
    document.title = previousTitle;
    try {
      root.unmount();
    } catch {
      // Ignore if already unmounted.
    }
    container.remove();
    style.remove();
    if (activeCleanup === cleanup) {
      activeCleanup = null;
    }
  };

  // On iOS Safari & Android Chrome PWA, `afterprint` can fire early while the
  // print preview is still snapshotting the DOM, so defer removal briefly.
  const onAfterPrint = () => {
    if (cleanupTimer) clearTimeout(cleanupTimer);
    cleanupTimer = setTimeout(cleanup, 1000);
  };

  activeCleanup = cleanup;
  window.addEventListener("afterprint", onAfterPrint);

  // Small extra tick ensures mobile WebViews apply the new head <style> rules.
  await new Promise((resolve) => setTimeout(resolve, 60));
  window.print();
}
