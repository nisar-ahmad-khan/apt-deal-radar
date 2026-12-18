import { BRAND } from "@/lib/brand";
/* eslint-disable @next/next/no-img-element */
export function Logo({ light = false, size = 32 }: { light?: boolean; size?: number }) {
  // Wordmark split like the brand logo: first word-part in primary, "Wren"-style tail in accent.
  const m = BRAND.name.match(/^([A-Z][a-z]+)(.*)$/);
  const a = m ? m[1] : BRAND.name;
  const b = m ? m[2] : "";
  return (
    <span className="inline-flex items-center gap-2">
      <img src={BRAND.icon} alt="" width={size} height={size} className="rounded-lg" />
      <span className="text-xl font-extrabold tracking-tight">
        <span style={{ color: light ? "#fff" : BRAND.primary }}>{a}</span>
        <span style={{ color: BRAND.accent }}>{b}</span>
      </span>
    </span>
  );
}
