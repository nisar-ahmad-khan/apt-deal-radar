"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { DistressedDeal } from "@/lib/distressed";
import { leadHeadline, leadStatus, type LeadStatus } from "@/lib/grok";
import { compactUsd, usd } from "@/lib/format";
import { isOriginalLoanAmount } from "@/lib/leadDeal";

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

export default function Leads() {
  const [deals, setDeals] = useState<DistressedDeal[] | null>(null);
  const [state, setState] = useState("ALL");
  const [months, setMonths] = useState("24");
  const [q, setQ] = useState("");

  useEffect(() => {
    fetch("/api/distressed").then((r) => r.json()).then((j) => setDeals(j.deals ?? [])).catch(() => setDeals([]));
  }, []);

  const states = useMemo(() => {
    const n: Record<string, number> = {};
    for (const d of deals ?? []) if (d.state) n[d.state] = (n[d.state] ?? 0) + 1;
    return Object.entries(n).sort((a, b) => a[0].localeCompare(b[0]));
  }, [deals]);

  const shown = useMemo(() => {
    const text = q.trim().toLowerCase();
    return (deals ?? [])
      .filter((d) => state === "ALL" || d.state === state)
      .filter((d) => months === "any" || d.caseType !== "maturing-loan" || monthsUntil(d.maturityDate) <= Number(months))
      .filter((d) => !text || `${d.propertyName} ${d.address} ${d.ownerName ?? ""}`.toLowerCase().includes(text))
      .sort((a, b) => (a.maturityDate || a.auctionDate || "9999").localeCompare(b.maturityDate || b.auctionDate || "9999"));
  }, [deals, state, months, q]);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>Leads</h1>
        <p className="text-sm text-slate-600">Apartment loans coming due, from SEC and HUD filings, updated daily. Owners whose loan is maturing often need to refinance or sell.</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <select className="input-lg" value={state} onChange={(e) => setState(e.target.value)} aria-label="State" data-testid="filter-region">
          <option value="ALL">All states</option>
          {states.map(([s, n]) => <option key={s} value={s}>{s} ({n})</option>)}
        </select>
        <select className="input-lg" value={months} onChange={(e) => setMonths(e.target.value)} aria-label="Loan matures within" data-testid="filter-maturity">
          <option value="6">Matures within 6 months</option>
          <option value="12">Matures within 12 months</option>
          <option value="24">Matures within 24 months</option>
          <option value="any">Any maturity date</option>
        </select>
        <input className="input-lg" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, city or owner" aria-label="Search" />
      </div>

      {deals === null ? (
        <p className="text-slate-500">Loading leads…</p>
      ) : (
        <>
          <p className="text-sm font-semibold text-slate-600">{shown.length} lead{shown.length === 1 ? "" : "s"} · soonest maturity first</p>
          <div className="grid gap-3 md:grid-cols-2">
            {shown.map((d) => <LeadCard key={d.id} d={d} />)}
          </div>
          {!shown.length && (
            <div className="card p-6 text-center text-slate-600">
              <p className="text-lg font-bold">No leads match</p>
              <p className="mt-1">Try another state or a longer maturity window.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
