"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { DistressedDeal } from "@/lib/distressed";
import { leadHeadline, leadStatus, type LeadStatus } from "@/lib/grok";
import { compactUsd, usd } from "@/lib/format";
import { isOriginalLoanAmount } from "@/lib/leadDeal";
import { SearchIcon, UserIcon, ChartIcon, SlidersIcon } from "@/components/Icons";

const STATUS_STYLE: Record<LeadStatus, string> = {
  "Pre-foreclosure": "bg-amber-400 text-slate-900",
  "Auction scheduled": "bg-rose-600 text-white",
  Sold: "bg-slate-600 text-white",
  Foreclosure: "bg-rose-100 text-rose-800",
  "Maturing loan": "bg-sky-600 text-white",
};
const ORIGIN: Record<string, string> = {
  sample: "EXAMPLE — not a real case",
  "grok-bot": "From your Grok Bot",
  "ai-search": "Found by AI search — confirm on court site",
  webhook: "From Wren feed",
  upload: "You uploaded",
  edgar: "SEC EDGAR CMBS (ABS-EE)",
  hud: "HUD Active Insured Multifamily",
  freddie: "Freddie Mac MSIA",
  fannie: "Fannie Mae DUS Disclose",
};
const fmtDate = (iso?: string) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

const monthYear = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });

function Big({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className="truncate text-xl font-extrabold" style={{ color: "var(--brand)" }}>{value}</div></div>;
}

function LeadCard({ d }: { d: DistressedDeal }) {
  const st = leadStatus(d);
  const maturing = d.caseType === "maturing-loan";
  return (
    <div className="card p-4" data-testid="lead-card">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-lg px-3 py-1 text-sm font-extrabold ${STATUS_STYLE[st]}`}>{st}</span>
        {d.origin === "sample" && <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">EXAMPLE</span>}
      </div>
      <p className="mt-2 text-base font-bold leading-snug text-slate-900">{leadHeadline(d)}</p>
      <p className="truncate text-sm text-slate-500">{d.propertyName}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Big label={!maturing ? "Owed" : isOriginalLoanAmount(d.loanSource) ? "Original loan" : "Loan balance"} value={d.amountOwed ? compactUsd(d.amountOwed) : "—"} />
        <Big label="Lender value" value={d.estValue ? compactUsd(d.estValue) : "—"} />
        <Big
          label={maturing ? "Matures" : "Auction"}
          value={(maturing ? d.maturityDate : d.auctionDate) ? monthYear(maturing ? d.maturityDate! : d.auctionDate!) : "—"}
        />
      </div>
      {d.ownerName && (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <span className="font-semibold">Owner:</span> {d.ownerName}
          {d.ownerMailingAddress && <span className="block text-xs text-slate-500">Mail: {d.ownerMailingAddress}</span>}
        </p>
      )}
      <Link className="btn-accent mt-3 w-full !min-h-12 !text-base" href={`/app?distressed=${d.id}`}>Analyze this deal →</Link>
      <details className="mt-2 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-slate-500">More details</summary>
        <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm text-slate-700">
          <dt className="text-slate-500">Address</dt><dd>{d.address}</dd>
          <dt className="text-slate-500">Units</dt><dd>{d.units || "—"}{d.units && d.amountOwed ? ` · ${usd(d.amountOwed / d.units)} loan/unit` : ""}</dd>
          <dt className="text-slate-500">Lender</dt><dd>{d.lender || "—"}</dd>
          <dt className="text-slate-500">{maturing ? "Loan started" : "Filed"}</dt><dd>{fmtDate(d.filingDate)}</dd>
          {d.interestRate && <><dt className="text-slate-500">Loan rate</dt><dd>{d.interestRate.toFixed(2)}%</dd></>}
          {d.occupancyPct && <><dt className="text-slate-500">Occupancy</dt><dd>{d.occupancyPct.toFixed(1)}%</dd></>}
          {d.noi ? <><dt className="text-slate-500">Reported NOI</dt><dd>{usd(d.noi)}/yr{d.financialsEndDate ? ` (to ${fmtDate(d.financialsEndDate)})` : ""}</dd></> : null}
          <dt className="text-slate-500">Source</dt><dd>{d.loanSource || ORIGIN[d.origin] || d.origin}</dd>
        </dl>
        {d.sourceUrl && <a className="mt-2 inline-block font-semibold text-sky-700 underline" href={d.sourceUrl} target="_blank" rel="noreferrer">Open public record</a>}
      </details>
    </div>
  );
}

const monthsUntil = (iso?: string) => {
  if (!iso) return Infinity;
  const d = new Date(iso + "T12:00:00"), now = new Date();
  return (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth());
};

/** Every filter lives in the URL, so the homepage search and shared links open the same list. */
const DEFAULTS = {
  q: "", state: "ALL", months: "24", unitsMin: "", unitsMax: "", loanMin: "", loanMax: "",
  source: "all", ownerKnown: "", income: "", sort: "soonest",
};
type F = typeof DEFAULTS;
type K = keyof F;

const SOURCES: [string, string, (d: DistressedDeal) => boolean][] = [
  ["all", "All sources", () => true],
  ["sec", "SEC CMBS filings", (d) => d.origin === "edgar" || /EDGAR/i.test(d.loanSource ?? "")],
  ["hud", "HUD insured loans", (d) => d.origin === "hud" || /HUD/i.test(d.loanSource ?? "")],
  ["gse", "Fannie / Freddie", (d) => d.origin === "fannie" || d.origin === "freddie" || /Fannie|Freddie/i.test(d.loanSource ?? "")],
];
const SORTS: [string, string, (a: DistressedDeal, b: DistressedDeal) => number][] = [
  ["soonest", "Soonest maturity", (a, b) => (a.maturityDate || a.auctionDate || "9999").localeCompare(b.maturityDate || b.auctionDate || "9999")],
  ["loan", "Biggest loan", (a, b) => (b.amountOwed || 0) - (a.amountOwed || 0)],
  ["units", "Most units", (a, b) => (b.units || 0) - (a.units || 0)],
  ["perUnit", "Lowest loan per unit", (a, b) => (a.units && a.amountOwed ? a.amountOwed / a.units : Infinity) - (b.units && b.amountOwed ? b.amountOwed / b.units : Infinity)],
];
const LOAN_STEPS = [["", "Any"], ["1000000", "$1M"], ["2500000", "$2.5M"], ["5000000", "$5M"], ["10000000", "$10M"], ["25000000", "$25M"], ["50000000", "$50M"]];
const UNIT_STEPS = [["", "Any"], ["5", "5"], ["20", "20"], ["50", "50"], ["100", "100"], ["200", "200"], ["400", "400"]];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">{label}</span>{children}</label>;
}

function Leads() {
  const router = useRouter();
  const sp = useSearchParams();
  const [deals, setDeals] = useState<DistressedDeal[] | null>(null);
  const [f, setF] = useState<F>(() => {
    const o = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS) as K[]) { const v = sp.get(k); if (v !== null) o[k] = v; }
    return o;
  });
  const [more, setMore] = useState(() => ["unitsMin", "unitsMax", "loanMin", "loanMax", "source"].some((k) => sp.get(k)));

  useEffect(() => {
    fetch("/api/distressed").then((r) => r.json()).then((j) => setDeals(j.deals ?? [])).catch(() => setDeals([]));
  }, []);

  // Keep the URL in step with the filters (no history spam).
  useEffect(() => {
    const p = new URLSearchParams();
    for (const k of Object.keys(DEFAULTS) as K[]) if (f[k] !== DEFAULTS[k]) p.set(k, f[k]);
    const qs = p.toString();
    router.replace(`/app/distressed${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [f, router]);

  const set = (k: K) => (e: { target: { value: string } }) => setF((o) => ({ ...o, [k]: e.target.value }));
  const toggle = (k: K) => setF((o) => ({ ...o, [k]: o[k] ? "" : "1" }));

  const states = useMemo(() => {
    const n: Record<string, number> = {};
    for (const d of deals ?? []) if (d.state) n[d.state] = (n[d.state] ?? 0) + 1;
    return Object.entries(n).sort((a, b) => a[0].localeCompare(b[0]));
  }, [deals]);

  const shown = useMemo(() => {
    const text = f.q.trim().toLowerCase();
    const num = (v: string) => (v ? Number(v) : undefined);
    const uMin = num(f.unitsMin), uMax = num(f.unitsMax), lMin = num(f.loanMin), lMax = num(f.loanMax);
    const src = SOURCES.find(([k]) => k === f.source)?.[2] ?? (() => true);
    const sort = SORTS.find(([k]) => k === f.sort)?.[2] ?? SORTS[0][2];
    return (deals ?? [])
      .filter((d) => f.state === "ALL" || d.state === f.state)
      .filter((d) => f.months === "any" || d.caseType !== "maturing-loan" || monthsUntil(d.maturityDate) <= Number(f.months))
      .filter((d) => !text || `${d.propertyName} ${d.address} ${d.county} ${d.ownerName ?? ""} ${d.lender ?? ""}`.toLowerCase().includes(text))
      .filter((d) => (uMin === undefined || (d.units || 0) >= uMin) && (uMax === undefined || (d.units || 0) <= uMax))
      .filter((d) => (lMin === undefined || (d.amountOwed || 0) >= lMin) && (lMax === undefined || (d.amountOwed || 0) <= lMax))
      .filter(src)
      .filter((d) => !f.ownerKnown || !!d.ownerName)
      .filter((d) => !f.income || !!d.noi)
      .sort(sort);
  }, [deals, f]);

  const extraCount = (["unitsMin", "unitsMax", "loanMin", "loanMax", "source"] as K[]).filter((k) => f[k] !== DEFAULTS[k]).length;
  const anyActive = (Object.keys(DEFAULTS) as K[]).some((k) => k !== "sort" && f[k] !== DEFAULTS[k]);
  const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${on ? "text-white" : "border border-slate-200 bg-white text-slate-700 hover:border-sky-300"}`;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>Leads</h1>
          <p className="text-sm text-slate-600">Apartment loans coming due, from SEC and HUD filings, updated daily.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">Sort
          <select className="input !min-h-10 !w-auto" value={f.sort} onChange={set("sort")} aria-label="Sort leads">
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>

      <div className="card space-y-3 p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr]">
          <label className="relative block"><SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input-lg !pl-11 !text-base" value={f.q} onChange={set("q")} placeholder="City, property, owner or lender" aria-label="Search" /></label>
          <select className="input-lg !text-base" value={f.state} onChange={set("state")} aria-label="State" data-testid="filter-region">
            <option value="ALL">All states</option>
            {states.map(([s, n]) => <option key={s} value={s}>{s} ({n})</option>)}
          </select>
          <select className="input-lg !text-base" value={f.months} onChange={set("months")} aria-label="Loan matures within" data-testid="filter-maturity">
            <option value="6">Matures within 6 months</option>
            <option value="12">Matures within 12 months</option>
            <option value="24">Matures within 24 months</option>
            <option value="any">Any maturity date</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => toggle("ownerKnown")} className={chip(!!f.ownerKnown)} style={f.ownerKnown ? { background: "var(--accent)" } : undefined}><UserIcon size={16} />Owner known</button>
          <button onClick={() => toggle("income")} className={chip(!!f.income)} style={f.income ? { background: "var(--accent)" } : undefined}><ChartIcon size={16} />Reported income</button>
          <button onClick={() => setMore((m) => !m)} className={chip(more)} style={more ? { background: "var(--brand)" } : undefined} aria-expanded={more} data-testid="more-filters">
            <SlidersIcon size={16} />More filters{extraCount ? ` · ${extraCount}` : ""}
          </button>
          {anyActive && <button onClick={() => setF({ ...DEFAULTS, sort: f.sort })} className="ml-auto text-sm font-semibold text-slate-500 underline hover:text-slate-800">Clear all</button>}
        </div>
        {more && (
          <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Units">
              <div className="flex items-center gap-2">
                <select className="input" value={f.unitsMin} onChange={set("unitsMin")} aria-label="Minimum units">{UNIT_STEPS.map(([v, l]) => <option key={v} value={v}>{v ? `${l}+` : "Min: any"}</option>)}</select>
                <span className="text-slate-400">to</span>
                <select className="input" value={f.unitsMax} onChange={set("unitsMax")} aria-label="Maximum units">{UNIT_STEPS.map(([v, l]) => <option key={v} value={v}>{v ? l : "Max: any"}</option>)}</select>
              </div>
            </Field>
            <Field label="Loan amount">
              <div className="flex items-center gap-2">
                <select className="input" value={f.loanMin} onChange={set("loanMin")} aria-label="Minimum loan">{LOAN_STEPS.map(([v, l]) => <option key={v} value={v}>{v ? `${l}+` : "Min: any"}</option>)}</select>
                <span className="text-slate-400">to</span>
                <select className="input" value={f.loanMax} onChange={set("loanMax")} aria-label="Maximum loan">{LOAN_STEPS.map(([v, l]) => <option key={v} value={v}>{v ? l : "Max: any"}</option>)}</select>
              </div>
            </Field>
            <Field label="Data source">
              <select className="input" value={f.source} onChange={set("source")}>{SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </Field>
          </div>
        )}
      </div>

      {deals === null ? (
        <div className="grid gap-3 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-52 animate-pulse bg-slate-100" />)}</div>
      ) : (
        <>
          <p className="text-sm font-semibold text-slate-600">{shown.length} of {deals.length} lead{deals.length === 1 ? "" : "s"}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {shown.map((d) => <LeadCard key={d.id} d={d} />)}
          </div>
          {!shown.length && (
            <div className="card p-6 text-center text-slate-600">
              <p className="text-lg font-bold">No leads match</p>
              <p className="mt-1">Loosen a filter, or</p>
              <button className="btn-primary mt-3" onClick={() => setF({ ...DEFAULTS })}>Clear all filters</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Page() { return <Suspense><Leads /></Suspense>; }
