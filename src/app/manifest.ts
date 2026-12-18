import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: BRAND.name,
    short_name: BRAND.name,
    description: BRAND.tagline,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: BRAND.primary,
    orientation: "portrait",
    categories: ["finance", "business", "productivity"],
    screenshots: [
      { src: "/screenshots/mobile-1.png", sizes: "780x1688", type: "image/png", form_factor: "narrow", label: "Key numbers" },
      { src: "/screenshots/desktop-1.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "Underwriting" },
    ],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
