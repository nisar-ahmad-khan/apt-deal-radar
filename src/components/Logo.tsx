import { BRAND } from "@/lib/brand";
/* eslint-disable @next/next/no-img-element */
/** App icon + wordmark split like the logo: "AptDeal" in navy (or white), "Radar" in green. */
export function Logo({ light = false, size = 32 }: { light?: boolean; size?: number }) {
  const m = BRAND.name.match(/^(.*?)([A-Z][a-z]+)$/);
  const a = m ? m[1] : BRAND.name;
  const b = m ? m[2] : "";
  return (
    <span className="inline-flex items-center gap-2">
      <img src="/logo-icon.png" alt="" width={size} height={size} className="rounded-lg" />
      <span className="text-xl font-extrabold italic tracking-tight">
        <span style={{ color: light ? "#fff" : BRAND.primary }}>{a}</span>
        <span style={{ color: light ? "#4ade80" : BRAND.accent }}>{b}</span>
      </span>
    </span>
  );
}

/** The full illustrated wordmark (buildings + radar). */
export function Wordmark({ className = "" }: { className?: string }) {
  return <img src="/logo.png" alt={BRAND.name} width={900} height={366} className={className} />;
}
