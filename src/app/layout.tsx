import type { Metadata, Viewport } from "next";
import { Doto, Inter_Tight, JetBrains_Mono, Silkscreen } from "next/font/google";
import { seo } from "@/content/hackvita";
import { getPublicEventConfig } from "@/server/domain/public-config";
import { MotionProvider, motionBootScript } from "@/lib/motion";
import { MotionToggle } from "@/components/chrome/MotionToggle";
import { Grain } from "@/components/chrome/Grain";
import "./globals.css";
import "../styles/chrome.css";
import "../styles/sections.css";
import "../styles/app.css";

const sans = Inter_Tight({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-inter-tight", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-jetbrains", display: "swap" });
const pixel = Silkscreen({ subsets: ["latin"], weight: ["400"], variable: "--font-silkscreen", display: "swap" });
const dot = Doto({ subsets: ["latin"], weight: ["700", "900"], variable: "--font-doto", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const config = await getPublicEventConfig();
  const title =
    config.statusLabel && config.statusLabel !== "Coming Soon"
      ? `${config.eventName} — ${config.statusLabel}`
      : seo.title;
  const siteUrl = config.siteUrl;
  const ogImages = siteUrl
    ? [{ url: "/og.png", width: 1200, height: 630, alt: title }]
    : undefined;

  return {
    metadataBase: siteUrl ? new URL(siteUrl) : undefined,
    title: {
      default: title,
      template: `%s | ${config.eventName}`,
    },
    description: seo.description,
    alternates: siteUrl ? { canonical: "/" } : undefined,
    openGraph: {
      title,
      description: seo.description,
      url: siteUrl ?? undefined,
      siteName: config.eventName,
      images: ogImages,
      type: "website",
    },
    twitter: {
      card: ogImages ? "summary_large_image" : "summary",
      title,
      description: seo.description,
      images: ogImages ? ["/og.png"] : undefined,
    },
    icons: { icon: "/icon.svg" },
  };
}

export const viewport: Viewport = {
  themeColor: "#050006",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} ${pixel.variable} ${dot.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: motionBootScript }} />
        <noscript>
          <style>{`.preloader{display:none!important}`}</style>
        </noscript>
      </head>
      <body>
        <MotionProvider>
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          {children}
          <MotionToggle />
          <Grain />
        </MotionProvider>
      </body>
    </html>
  );
}
