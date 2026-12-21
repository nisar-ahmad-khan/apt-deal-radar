import Link from "next/link";
import { cookies } from "next/headers";
import { BRAND } from "@/lib/brand";
import { Logo, Wordmark } from "@/components/Logo";
import { Footer } from "@/components/Footer";
import { HeroSearch } from "@/components/home/HeroSearch";
import { getStore } from "@/lib/db";
import { SESSION_COOKIE, verifySession, sessionSecret } from "@/lib/session";
import { compactUsd } from "@/lib/format";
import type { DistressedDeal } from "@/lib/distressed";
import { siteLocked } from "@/lib/siteLock";
import { ComingSoon } from "@/components/ComingSoon";
import { RadarIcon, CalculatorIcon, ClipboardIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: RadarIcon, t: "Find a lead", d: "Apartment loans coming due, pulled every day from SEC and HUD filings. Florida leads include the owner and their mailing address." },
  { icon: CalculatorIcon, t: "Analyze it", d: "See the verdict, the most you should offer, and what breaks the deal under stress. Every estimate is marked so you know what to confirm." },
  { icon: ClipboardIcon, t: "Keep the good ones", d: "Save deals, track where each one stands, and write an offer memo with LOI points in one click." },
];
const SOURCES = ["SEC EDGAR commercial mortgage filings", "HUD insured multifamily loans", "Florida property roll", "FRED interest rates"];

const monthsUntil = (iso?: string) => {
  if (!iso) return Infinity;
  const d = new Date(iso + "T12:00:00"), now = new Date();
  return (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth());
};

async function leadStats() {
  try {
    const all = (await getStore().listDistressed()).filter((d) => !d.userId && d.caseType === "maturing-loan");
    const states: Record<string, number> = {};
    for (const d of all) if (d.state) states[d.state] = (states[d.state] ?? 0) + 1;
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = all.filter((d) => (d.maturityDate ?? "") >= today);
    const soon = upcoming.filter((d) => monthsUntil(d.maturityDate) <= 12);
    return {
      total: all.length,
      states: Object.entries(states).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) as [string, number][],
      within12: soon.length,
      units: all.reduce((a, d) => a + (d.units || 0), 0),
      debt: all.reduce((a, d) => a + (d.amountOwed || 0), 0),
      soonest: [...upcoming].sort((a, b) => (a.maturityDate || "").localeCompare(b.maturityDate || "")).slice(0, 3),
    };
  } catch {
    return null;
  }
}

/** Animated radar rings, echoing the logo. Pure decoration. */
function Radar({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden>
      <defs>
        <radialGradient id="rg" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#059de7" stopOpacity=".18" /><stop offset="100%" stopColor="#059de7" stopOpacity="0" /></radialGradient>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#4ade80" stopOpacity="0" /><stop offset="100%" stopColor="#4ade80" stopOpacity=".45" /></linearGradient>
      </defs>
      <circle cx="200" cy="200" r="198" fill="url(#rg)" />
      {[60, 110, 160, 198].map((r) => <circle key={r} cx="200" cy="200" r={r} fill="none" stroke="#059de7" strokeOpacity=".35" strokeWidth="1.5" />)}
      <line x1="2" y1="200" x2="398" y2="200" stroke="#059de7" strokeOpacity=".25" />
      <line x1="200" y1="2" x2="200" y2="398" stroke="#059de7" strokeOpacity=".25" />
      <g className="radar-sweep" style={{ transformOrigin: "200px 200px" }}>
        <path d="M200 200 L398 200 A198 198 0 0 0 386 132 Z" fill="url(#sweep)" />
      </g>
      <circle cx="292" cy="118" r="6" fill="#ef4444" className="radar-blip" />
      <circle cx="130" cy="268" r="4" fill="#4ade80" className="radar-blip" style={{ animationDelay: "1.2s" }} />
    </svg>
  );
}

function LeadPreview({ d }: { d: DistressedDeal }) {
  return (
    <Link href={`/app?distressed=${d.id}`} className="card block p-4 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md px-2 py-0.5 text-xs font-bold text-white" style={{ background: "var(--sky)" }}>Matures {new Date(d.maturityDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>
        <span className="text-xs font-semibold text-slate-500">{d.state}</span>
      </div>
      <p className="mt-2 truncate font-bold text-slate-900">{d.propertyName}</p>
      <p className="truncate text-sm text-slate-500">{d.address}</p>
      <p className="mt-2 text-sm text-slate-700"><strong>{d.units || "—"}</strong> units · <strong>{d.amountOwed ? compactUsd(d.amountOwed) : "—"}</strong> loan</p>
    </Link>
  );
}

export default async function Home() {
  if (siteLocked()) return <ComingSoon />;
  const signedIn = !!(await verifySession((await cookies()).get(SESSION_COOKIE)?.value, sessionSecret()));
  const stats = await leadStats();

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="flex min-h-11 items-center"><Logo size={36} /></Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <a href="#how" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 sm:inline">How it works</a>
            {signedIn ? (
              <>
                <Link href="/app/distressed" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 sm:inline">Leads</Link>
                <Link href="/app/deals" className="hidden rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 sm:inline">My deals</Link>
                <Link href="/app/distressed" className="btn-primary">Open app</Link>
              </>
            ) : (
              <>
                <Link href="/login" className="rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100">Sign in</Link>
                <Link href="/signup" className="btn-primary">Sign up</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero: logo, promise and the search */}
      <section className="relative overflow-hidden bg-gradient-to-b from-sky-50 via-white to-white">
        <Radar className="pointer-events-none absolute -right-40 -top-24 hidden w-[620px] opacity-70 md:block" />
        <Radar className="pointer-events-none absolute -left-52 bottom-0 hidden w-[420px] opacity-30 lg:block" />
        <div className="relative mx-auto max-w-6xl px-4 pb-14 pt-10 md:pb-20 md:pt-14">
          <Wordmark className="mx-auto h-auto w-[280px] sm:w-[380px]" />
          <h1 className="mx-auto mt-6 max-w-3xl text-center text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl" style={{ color: BRAND.primary }}>
            Find apartment owners <span style={{ color: BRAND.accent }}>before their loan comes due</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-center text-base text-slate-600 sm:text-lg">
            Search maturing multifamily loans across the US, see who owns the building, and know your max offer before you call.
          </p>
          <div className="mx-auto mt-8 max-w-5xl">
            <HeroSearch states={stats?.states ?? []} />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm">
              <span className="text-slate-500">Popular:</span>
              {(stats?.states ?? []).slice(0, 5).map(([s, n]) => (
                <Link key={s} href={`/app/distressed?state=${s}`} className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700">{s} <span className="font-normal text-slate-400">{n}</span></Link>
              ))}
              <Link href="/app/distressed?months=12" className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700">Next 12 months</Link>
              <Link href="/app/distressed?ownerKnown=1" className="rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-slate-700 hover:border-sky-300 hover:text-sky-700">Owner known</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Live numbers */}
      {stats && stats.total > 0 && (
        <section className="brand-gradient text-white">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 md:grid-cols-4">
            {[
              [stats.total.toLocaleString(), "maturing apartment loans"],
              [stats.within12.toLocaleString(), "come due in 12 months"],
              [stats.units.toLocaleString(), "apartment units"],
              [compactUsd(stats.debt), "of debt to refinance"],
            ].map(([v, l]) => (
              <div key={l} className="text-center">
                <div className="text-3xl font-extrabold sm:text-4xl">{v}</div>
                <div className="mt-1 text-sm text-sky-100">{l}</div>
              </div>
            ))}
          </div>
          <p className="pb-6 text-center text-xs text-sky-200/80">Across {stats.states.length} states · updated daily from public filings</p>
        </section>
      )}

      {/* Signed-in users see the next loans to mature right away */}
      {signedIn && stats && stats.soonest.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-14">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-2xl font-extrabold" style={{ color: BRAND.primary }}>Maturing next</h2>
            <Link href="/app/distressed" className="text-sm font-semibold text-sky-700 hover:underline">See all leads →</Link>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">{stats.soonest.map((d) => <LeadPreview key={d.id} d={d} />)}</div>
        </section>
      )}

      <section id="how" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-2xl font-extrabold sm:text-3xl" style={{ color: BRAND.primary }}>How it works</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {STEPS.map((f, i) => (
            <div key={f.t} className="card relative p-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl" style={{ background: "linear-gradient(135deg,#e0f2fe,#dcfce7)", color: BRAND.primary }}><f.icon size={24} /></div>
              <p className="mt-4 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--sky)" }}>Step {i + 1}</p>
              <h3 className="text-lg font-bold" style={{ color: BRAND.primary }}>{f.t}</h3>
              <p className="mt-1 text-sm text-slate-600">{f.d}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
          <p className="text-sm font-semibold text-slate-800">Built on public records</p>
          <div className="flex flex-wrap justify-center gap-2">{SOURCES.map((x) => <span key={x} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{x}</span>)}</div>
          <p className="max-w-2xl text-xs text-slate-500">Rents and asking prices are not in these sources, so the app marks every estimate and tells you what to confirm with the seller.</p>
          {!signedIn && <Link href="/signup" className="btn-accent mt-2 !px-6">Create your free account</Link>}
        </div>
      </section>
      <Footer />
    </div>
  );
}
