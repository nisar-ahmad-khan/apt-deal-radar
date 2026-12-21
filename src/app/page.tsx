import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";

const STEPS = [
  { t: "1. Find a lead", d: "Apartment loans coming due in the next 24 months, from SEC and HUD filings, updated every day. Florida leads show the owner and mailing address." },
  { t: "2. Analyze it", d: "Price, rent, down payment and rate in. Out comes a pass or fail, the most you should offer, and what breaks the deal under stress." },
  { t: "3. Keep the good ones", d: "Save deals to your list, track where each one stands, and write an offer memo with LOI points in one click." },
];
const SOURCES = ["SEC EDGAR commercial mortgage loan filings", "HUD insured multifamily loans", "Florida Department of Revenue property roll", "FRED interest rates"];

export default function Landing() {
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <a href="#how" className="hidden text-slate-600 hover:text-slate-900 sm:inline">How it works</a>
          <Link href="/login" className="btn-primary">Sign in</Link>
        </nav>
      </header>

      <section className="relative overflow-hidden" style={{ background: BRAND.primary }}>
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div className="text-white">
            <p className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-semibold text-slate-900" style={{ background: BRAND.accent }}>
              Private beta
            </p>
            <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">{BRAND.tagline}</h1>
            <p className="mt-4 text-lg text-slate-200">
              Find apartment owners whose loans are coming due, see what the building is worth to you, and know your max offer before you call.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="btn-accent text-base">Sign in with your invite code</Link>
              <a href="#how" className="btn border border-white/40 text-white hover:bg-white/10">How it works</a>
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

      <section id="how" className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-2xl font-bold" style={{ color: BRAND.primary }}>How it works</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map((f) => (
            <div key={f.t} className="card p-5">
              <div className="mb-2 h-1 w-10 rounded" style={{ background: BRAND.accent }} />
              <h3 className="font-semibold">{f.t}</h3>
              <p className="mt-1 text-sm text-slate-600">{f.d}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">
          <p className="font-semibold text-slate-800">Where the data comes from</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{SOURCES.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="mt-2">Rents and asking prices are not in these sources: the app marks every estimate so you know what to confirm with the seller.</p>
        </div>
      </section>
      <Footer />
    </div>
  );
}
