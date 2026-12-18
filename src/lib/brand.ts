import brandJson from "@/brand.json";
/** Single source of truth for branding. Swap src/brand.json (or run `npm run brand`). */
export const BRAND = {
  name: brandJson.name,
  tagline: brandJson.tagline,
  primary: brandJson.primaryColor,
  accent: brandJson.accentColor,
  icon: "/icon-192.png",
  logo: "/logo.png",
};
