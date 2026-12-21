import { BRAND } from "@/lib/brand";
/* eslint-disable @next/next/no-img-element */

/** Full-screen "Building something amazing" page shown while the site is locked. Pure CSS/SVG animation. */
export function ComingSoon() {
  return (
    <main className="lock-page relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden px-6 text-center text-white">
      {/* Radar backdrop */}
      <svg viewBox="0 0 600 600" className="pointer-events-none absolute left-1/2 top-1/2 w-[900px] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-60 sm:w-[1100px]" aria-hidden>
        <defs>
          <radialGradient id="lk-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#059de7" stopOpacity=".25" />
            <stop offset="100%" stopColor="#059de7" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lk-sweep" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4ade80" stopOpacity="0" />
            <stop offset="100%" stopColor="#4ade80" stopOpacity=".35" />
          </linearGradient>
        </defs>
        <circle cx="300" cy="300" r="298" fill="url(#lk-glow)" />
        {[70, 140, 210, 280].map((r) => <circle key={r} cx="300" cy="300" r={r} fill="none" stroke="#059de7" strokeOpacity=".22" strokeWidth="1.5" />)}
        <line x1="20" y1="300" x2="580" y2="300" stroke="#059de7" strokeOpacity=".14" />
        <line x1="300" y1="20" x2="300" y2="580" stroke="#059de7" strokeOpacity=".14" />
        <g className="radar-sweep" style={{ transformOrigin: "300px 300px" }}>
          <path d="M300 300 L580 300 A280 280 0 0 0 560 196 Z" fill="url(#lk-sweep)" />
        </g>
        <circle cx="420" cy="190" r="5" fill="#4ade80" className="radar-blip" />
        <circle cx="170" cy="400" r="4" fill="#059de7" className="radar-blip" style={{ animationDelay: "1s" }} />
        <circle cx="390" cy="440" r="4" fill="#ef4444" className="radar-blip" style={{ animationDelay: "1.8s" }} />
      </svg>

      {/* Lock */}
      <div className="lock-float relative">
        <div className="lock-halo absolute inset-0 -z-10 rounded-full" aria-hidden />
        <svg viewBox="0 0 120 140" width="132" height="154" role="img" aria-label="Locked">
          <defs>
            <linearGradient id="lk-body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#cfe7ff" />
            </linearGradient>
            <linearGradient id="lk-shackle" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="100%" stopColor="#059de7" />
            </linearGradient>
          </defs>
          <g className="lock-shackle">
            <path d="M32 62V42a28 28 0 0 1 56 0v20" fill="none" stroke="url(#lk-shackle)" strokeWidth="12" strokeLinecap="round" />
          </g>
          <rect x="14" y="60" width="92" height="74" rx="16" fill="url(#lk-body)" />
          <rect x="14" y="60" width="92" height="74" rx="16" fill="none" stroke="#059de7" strokeOpacity=".5" strokeWidth="2" />
          <circle cx="60" cy="92" r="10" fill={BRAND.primary} />
          <rect x="55.5" y="96" width="9" height="20" rx="4.5" fill={BRAND.primary} />
        </svg>
      </div>

      <div className="relative mt-8 flex items-center gap-2">
        <img src="/logo-icon.png" alt="" width={32} height={32} className="rounded-lg" />
        <span className="text-xl font-extrabold italic tracking-tight">AptDeal<span className="text-green-400">Radar</span></span>
      </div>

      <h1 className="lock-rise relative mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
        Building something <span className="lock-shimmer">amazing</span>
      </h1>
      <p className="lock-rise relative mt-4 max-w-xl text-base text-sky-100/85 sm:text-lg" style={{ animationDelay: ".15s" }}>
        We&apos;re putting the finishing touches on a better way to find apartment owners before their loan comes due.
      </p>

      <div className="relative mt-8 inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-sky-100 backdrop-blur" role="status">
        <span className="lock-dots" aria-hidden><i /><i /><i /></span>
        Coming soon
      </div>
    </main>
  );
}
