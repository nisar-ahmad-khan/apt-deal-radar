import type { Metadata, Viewport } from "next";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import Script from "next/script";

export const metadata: Metadata = {
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description: BRAND.tagline,
  icons: { icon: "/favicon-32.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: BRAND.primary, width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ ["--brand" as string]: BRAND.primary, ["--accent" as string]: BRAND.accent }}>
        {children}
        <Script id="sw" strategy="afterInteractive">{`if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});`}</Script>
      </body>
    </html>
  );
}
