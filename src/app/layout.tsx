import type { Metadata } from "next";
import "@/styles/index.css";
import { ThemeProvider } from "@/context/ThemeContext";
import Script from "next/script";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import ClientWidgets from "@/components/ClientWidgets";
import { SettingsProvider } from "@/context/SettingsContext";
import { getSiteSettings } from "@/lib/getSiteSettings";

const SITE_URL = "https://riwajweddings.com";

function toAbsoluteUrl(url?: string): string {
  if (!url || !url.trim()) return `${SITE_URL}/og-image.jpg`;
  const trimmed = url.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `${SITE_URL}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

// ─── Dynamic Site-wide Metadata (uses #1 Homepage Hero Slide for OG image/title/description) ───
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  const slides = Array.isArray(settings?.heroSlides)
    ? [...settings.heroSlides].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : [];
  const firstSlide = slides[0];

  const brandName = settings?.siteName || "RIWAJ Weddings & Events";
  const defaultTitle = "RIWAJ | Best Wedding Planner in Rewa, Madhya Pradesh";
  const defaultDesc =
    "RIWAJ is Rewa's premier luxury wedding & event planning company. We craft magical, customised celebrations across Madhya Pradesh — Baraat, Sangeet, Mehndi, Reception and beyond. 500+ happy couples since 2013.";

  const ogTitle = firstSlide?.title?.trim() || defaultTitle;
  const ogDescription = firstSlide?.subtitle?.trim() || settings?.tagline?.trim() || defaultDesc;
  const ogImage = toAbsoluteUrl(firstSlide?.image?.url);

  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: defaultTitle,
      template: "%s | RIWAJ",
    },
    description: defaultDesc,
    keywords: [
      "RIWAJ",
      "RIWAJ wedding planner",
      "wedding planner Rewa",
      "shaadi planner Rewa MP",
      "wedding decorator Rewa",
      "event management Rewa",
      "wedding planner Madhya Pradesh",
      "Indian wedding planner",
      "best wedding planner MP",
      "marriage planner Rewa",
      "wedding decoration Rewa",
    ],
    authors: [{ name: brandName, url: SITE_URL }],
    creator: brandName,
    publisher: brandName,
    category: "Wedding & Event Planning",
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: SITE_URL,
      siteName: brandName,
      title: ogTitle,
      description: ogDescription,
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: ogTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [ogImage],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    alternates: {
      canonical: SITE_URL,
    },
    manifest: "/manifest.webmanifest",
    applicationName: "RIWAJ Events",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "RIWAJ Events",
    },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
        { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const settings = await getSiteSettings();

  return (
    <html
      lang="en-IN"
      className="scroll-smooth"
    >
      <head>
        {/* ── PWA Manifest and Theme ── */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="RIWAJ Events" />
        <meta name="application-name" content="RIWAJ Events" />
        <meta name="theme-color" content="#7a2e35" />

        {/* ── Fonts ── */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400&display=swap"
        />

        {/* ── Preconnect to image hosts. The hero image itself is preloaded by
             next/image (priority) with the right size for each screen. ── */}
        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link rel="preconnect" href="https://images.unsplash.com" />

        {/* ── Viewport ── */}
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="google-site-verification" content="4nonbC24VepRpUfhhrnMtmWSevxuth55PkAi4Ken6uM" />

        {/* ── Local Business Schema (JSON-LD) ── */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "LocalBusiness",
              name: settings.siteName || "RIWAJ Weddings & Events",
              description: settings.tagline || "Luxury wedding and event planning company in Rewa, Madhya Pradesh",
              url: SITE_URL,
              telephone: settings.primaryPhone || "+91 98935 18332",
              email: settings.primaryEmail || "riwajweddingplanner@gmail.com",
              address: {
                "@type": "PostalAddress",
                streetAddress: settings.address || "Rewa",
                addressLocality: "Rewa",
                addressRegion: "Madhya Pradesh",
                postalCode: "486001",
                addressCountry: "IN",
              },
              geo: {
                "@type": "GeoCoordinates",
                latitude: "24.5362",
                longitude: "81.2882",
              },
              openingHours: "Mo-Su 09:00-20:00",
              priceRange: "₹₹₹",
              image: toAbsoluteUrl(settings.heroSlides?.[0]?.image?.url),
              sameAs: [
                settings.socialLinks?.instagram || "https://www.instagram.com/riwaj.wedding/",
                settings.socialLinks?.facebook || "https://www.facebook.com/riwajweddingandevents/",
                settings.socialLinks?.youtube || "https://www.youtube.com/@riwajweddings",
              ].filter(Boolean),
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: "4.9",
                reviewCount: "500",
              },
            }),
          }}
        />
      </head>
      <body className="antialiased font-sans">
        <ThemeProvider>
          <SettingsProvider initialSettings={settings}>
            {children}
            <ClientWidgets />
            <ServiceWorkerRegister />
          </SettingsProvider>
        </ThemeProvider>
        {/* Google Analytics */}
        <Script src="https://www.googletagmanager.com/gtag/js?id=G-39TJ68LG6V" strategy="afterInteractive" />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-39TJ68LG6V');
          `}
        </Script>
      </body>
    </html>
  );
}
