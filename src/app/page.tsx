import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PLANS, CREDIT_PACKS } from "@/lib/plans";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";

const FEATURES = [
  { t: "Full underwriting in minutes", d: "NOI, going-in & stabilized cap, cash-on-cash, DSCR, debt yield, 5-year pro forma, IRR, equity multiple and refi cash-out." },
  { t: "Max offer solver", d: "The highest price that still hits your IRR and lender DSCR — after Florida's property-tax reset on sale." },
  { t: "Florida stress tests", d: "Rents −10%, rate +1%, insurance +30% and tax reassessment at county millage, side by side." },
  { t: "Distressed deals first", d: "Pre-foreclosures, foreclosures and REOs from the Wren court-docket bot flow straight in. One click to underwrite." },
  { t: "Comps & cap rates", d: "Import sales comps by CSV or Florida DOR NAL/SDF files; get $/unit, $/sf and implied caps." },
  { t: "Replacement cost", d: "Garden and mid-rise construction cost estimator so you know when you're buying below what it costs to build." },
  { t: "Public market data", d: "HUD Fair Market Rents, Census ACS median rent and FRED rates — every number shows its source and date." },
  { t: "AI deal memo", d: "Summary, risks, offer strategy and LOI bullets written from your numbers in seconds." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <a href="#pricing" className="hidden text-slate-600 hover:text-slate-900 sm:inline">Pricing</a>
          <Link href="/login" className="btn-primary">Sign in</Link>
        </nav>
      </header>

      <section className="relative overflow-hidden" style={{ background: BRAND.primary }}>
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div className="text-white">
            <p className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-semibold text-slate-900" style={{ background: BRAND.accent }}>
              The ~$100/mo alternative to $2,000/mo CRE data platforms
            </p>
            <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">{BRAND.tagline}</h1>
            <p className="mt-4 text-lg text-slate-200">
              Built for Florida apartment investors: underwriting, stress tests, comps, replacement cost and a live feed of distressed multifamily from court dockets.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login?next=%2Fapp%3Fexample%3D1" className="btn-accent text-base">Request beta access</Link>
              <a href="#pricing" className="btn border border-white/40 text-white hover:bg-white/10">See pricing</a>
            </div>
          </div>
          <div className="card p-5 text-sm shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Example · 24 units · 1985 garden · Sarasota</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[["Asking", "$3.60M"], ["Going-in cap", "5.50%"], ["Max offer @14% IRR", "$3.10M"], ["Tax reset on sale", "+$8.9K/yr"]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">{k}</div><div className="text-xl font-bold" style={{ color: BRAND.primary }}>{v}</div></div>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-400">Illustrative example deal — open the app to see the full model.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-2xl font-bold" style={{ color: BRAND.primary }}>Everything you need to underwrite — none of the enterprise price tag</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.t} className="card p-5">
              <div className="mb-2 h-1 w-10 rounded" style={{ background: BRAND.accent }} />
              <h3 className="font-semibold">{f.t}</h3>
              <p className="mt-1 text-sm text-slate-600">{f.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="bg-slate-50 py-16">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-2xl font-bold" style={{ color: BRAND.primary }}>Simple pricing</h2>
          <p className="mt-1 text-slate-600">Underwriting math is unlimited on every plan. Credits are for AI deal memos.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-4">
            {PLANS.map((p) => (
              <div key={p.id} className={`card flex flex-col p-6 ${p.id === "pro" ? "ring-2" : ""}`} style={p.id === "pro" ? { ["--tw-ring-color" as string]: BRAND.accent } : undefined}>
                {p.id === "pro" && <span className="mb-2 self-start rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: BRAND.accent }}>Most popular</span>}
                <h3 className="text-lg font-bold">{p.name}</h3>
                <div className="mt-2 text-3xl font-extrabold" style={{ color: BRAND.primary }}>
                  {p.priceMonthly === 0 ? "Free" : `$${p.priceMonthly}`}<span className="text-sm font-normal text-slate-500">{p.priceMonthly ? "/mo" : ""}</span>
                </div>
                {p.priceYearly ? <div className="text-xs text-slate-500">or ${p.priceYearly}/yr</div> : null}
                <ul className="mt-4 flex-1 space-y-1.5 text-sm text-slate-700">
                  {p.features.map((f) => <li key={f}>✓ {f}</li>)}
                </ul>
                <Link href={p.priceMonthly ? `/app/account?plan=${p.id}` : "/app"} className={`${p.id === "pro" ? "btn-accent" : "btn-ghost"} mt-6`}>
                  {p.priceMonthly ? `Choose ${p.name}` : "Start free"}
                </Link>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-slate-600">Need more memos? Credit packs: {CREDIT_PACKS.map((c) => `${c.credits} for $${c.price}`).join(" · ")}.</p>
        </div>
      </section>
      <Footer />
    </div>
  );
}
