"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { DealInput, Results as R, MaxOffer, StressResult } from "@/lib/underwriting";
import { isFlorida } from "@/lib/underwriting";
import { verdict } from "@/lib/dealEdit";
import { compMetrics, summarizeComps, Comp } from "@/lib/comps";
import { estimateConstruction, CONSTRUCTION_DEFAULTS, suggestedDepreciationPct } from "@/lib/construction";
import { Stat, Badge, Section, KeyCard } from "./ui";
import { MarketTable } from "./MarketPanel";
import { usd, pct, x, compactUsd } from "@/lib/format";

export function KeyNumbers({ deal, r, m }: { deal: DealInput; r: R; m: MaxOffer }) {
  const v = verdict(deal, r);
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      <div className={`col-span-2 rounded-2xl p-4 text-white shadow-sm md:col-span-1 ${v.pass ? "bg-emerald-600" : "bg-rose-600"}`}>
        <div className="text-xs font-semibold uppercase tracking-wide text-white/80">Verdict</div>
        <div className="mt-1 text-3xl font-black">{v.pass ? "✓ PASS" : "✕ FAIL"}</div>
        <div className="text-xs text-white/90">{v.pass ? `Meets your ${deal.targets.targetIrrPct}% IRR & ${deal.financing.dscrTarget}x DSCR` : v.reasons.join(" · ")}</div>
      </div>
      <KeyCard label="Max offer" value={m.price > 0 ? compactUsd(m.price) : "—"} sub={m.price > 0 ? `${pct(m.vsAskingPct, 0)} vs asking` : "no price meets targets"} />
      <KeyCard label="Cap rate" value={pct(r.goingInCapPct, 1)} sub={`${pct(r.stabilizedCapPct, 1)} stabilized`} />
      <KeyCard label="Cash-on-cash" value={pct(r.cashOnCashPct, 1)} sub="year 1" tone={r.cashOnCashPct < 0 ? "bad" : undefined} />
      <KeyCard label="DSCR" value={x(r.dscr)} sub={`lender min ${deal.financing.dscrTarget}x`} tone={r.dscr < 1.2 ? "bad" : r.dscr < 1.3 ? "warn" : "good"} />
      <KeyCard label="5-yr IRR" value={pct(r.irrPct, 1)} sub={`target ${deal.targets.targetIrrPct}%`} tone={r.irrPct >= deal.targets.targetIrrPct ? "good" : "bad"} />
    </div>
  );
}

function CompsSummary({ deal, r }: { deal: DealInput; r: R }) {
  const [comps, setComps] = useState<Comp[] | null>(null);
  useEffect(() => { fetch("/api/comps").then((x) => x.json()).then((j) => setComps(j.comps)).catch(() => setComps([])); }, []);
  if (!comps) return <p className="text-sm text-slate-500">Loading…</p>;
  const units = deal.unitMix.reduce((a, u) => a + u.count, 0);
  const ms = comps.map((c) => compMetrics({ ...c, noi: c.noi ?? NaN, reportedCapPct: c.reportedCapPct ?? NaN, units: c.units ?? NaN, sf: c.sf ?? NaN }, r.noi / units));
  const s = summarizeComps(ms, { units, sf: r.totalSf, noi: r.noi });
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Median $/unit" value={usd(s.medianPricePerUnit)} sub={`subject ${usd(r.pricePerUnit)}`} />
        <Stat label="Median $/sf" value={usd(s.medianPricePerSf)} sub={`subject ${usd(r.pricePerSf)}`} />
        <Stat label="Median cap" value={pct(s.medianCapPct)} sub={`subject ${pct(r.goingInCapPct)}`} />
        <Stat label="Value by comps" value={compactUsd(s.impliedValueByPpu)} sub={`${s.count} comps`} />
      </div>
      <Link href="/app/comps" className="mt-2 inline-block text-sm font-semibold text-sky-700">Open comps →</Link>
    </div>
  );
}

function BuildCostSummary({ deal }: { deal: DealInput }) {
  const units = deal.unitMix.reduce((a, u) => a + u.count, 0);
  const sf = deal.unitMix.reduce((a, u) => a + u.count * u.sf, 0) / Math.max(1, units);
  const c = estimateConstruction({ ...CONSTRUCTION_DEFAULTS.garden, units, avgUnitSf: Math.round(sf), depreciationPct: suggestedDepreciationPct(deal.yearBuilt) }, deal.askingPrice);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="New build / unit" value={usd(c.perUnit)} sub="garden, FL defaults" />
        <Stat label="Asking vs new" value={pct(c.askingVsNewPct, 0)} tone={c.askingVsNewPct < 75 ? "good" : undefined} />
        <Stat label="Depreciated RC" value={compactUsd(c.depreciatedReplacementCost)} />
      </div>
      <p className="mt-2 text-xs text-slate-500">{c.verdict}</p>
      <Link href="/app/construction" className="mt-1 inline-block text-sm font-semibold text-sky-700">Edit build-cost assumptions →</Link>
    </div>
  );
}

export function ResultsPanel({ deal, r, m, stress, zip }: { deal: DealInput; r: R; m: MaxOffer; stress: StressResult[]; zip: string }) {
  const t = deal.targets.targetIrrPct;
  const units = deal.unitMix.reduce((a, u) => a + u.count, 0) || 1;
  const worst = stress.find((s) => s.name === "All combined");
  return (
    <div className="space-y-3">

      <Section title="Max offer details" preview={usd(m.price)}>
        <p className="text-sm text-slate-700">
          <strong>{usd(m.price)}</strong> ({usd(m.pricePerUnit)}/unit, {pct(m.vsAskingPct, 1)} vs asking) is the highest price that still hits <strong>IRR ≥ {t}%</strong>
          {deal.targets.targetCocPct > 0 ? <> and <strong>CoC ≥ {deal.targets.targetCocPct}%</strong></> : null} with lender <strong>DSCR ≥ {deal.financing.dscrTarget}x</strong>, {isFlorida(deal) ? "after Florida re-assesses taxes at that price" : "with taxes kept at the same share of price"}.
        </p>
        <p className="mt-2 text-xs text-slate-500">Binding: <Badge tone="sky">{m.bindingTarget}</Badge> · at max: IRR {pct(m.irrPct)}, CoC {pct(m.cocPct)}</p>
      </Section>

      <Section title="Income & expenses" preview={`NOI ${usd(r.noi)}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Gross rent" value={usd(r.gpr)} />
          <Stat label="Effective income" value={usd(r.egi)} />
          <Stat label="Expenses" value={usd(r.opex)} sub={`${pct(r.expenseRatioPct, 0)} · ${usd(r.opex / units)}/unit`} />
          <Stat label="NOI" value={usd(r.noi)} sub={`stabilized ${usd(r.stabilizedNoi)}`} />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-x-6 text-sm sm:grid-cols-2">
          {Object.entries(r.opexBreakdown).map(([k, v]) => (
            <div key={k} className="flex justify-between border-b border-slate-100 py-1.5"><span className="text-slate-600">{k}</span><span>{usd(v)}</span></div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">Price {usd(deal.purchasePrice)} · {usd(r.pricePerUnit)}/unit · {usd(r.pricePerSf)}/sf · GRM {r.grm.toFixed(2)} · breakeven occupancy {pct(r.breakevenOccupancyPct, 1)} · yield on cost {pct(r.yieldOnCostPct)}</p>
      </Section>

      <Section title="Financing & refi" preview={`Loan ${compactUsd(r.loan.loanAmount)}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Loan" value={usd(r.loan.loanAmount)} sub={`${pct((r.loan.loanAmount / deal.purchasePrice) * 100, 1)} LTV · ${r.loan.constraint}-sized`} />
          <Stat label="Debt service" value={usd(r.loan.annualDebtService)} sub={`${usd(r.loan.monthlyPayment)}/mo @ ${deal.financing.ratePct}%`} />
          <Stat label="Cash needed" value={usd(r.equityRequired)} sub={`reno ${compactUsd(r.renoBudget)} · closing ${compactUsd(r.closingCosts + r.loanFees)}`} />
          <Stat label="Debt yield" value={pct(r.debtYieldPct)} />
          <Stat label={r.refi ? `Refi cash-out (yr ${r.refi.year})` : "Refi"} value={r.refi ? usd(r.refi.cashOut) : "none"} sub={r.refi ? `value ${compactUsd(r.refi.value)}` : "not modeled"} tone={r.refi && r.refi.cashOut > 0 ? "good" : undefined} />
          <Stat label="Equity multiple" value={x(r.equityMultiple)} />
          <Stat label={`Sale (yr ${r.sale.year})`} value={compactUsd(r.sale.salePrice)} sub={`${deal.assumptions.exitCapRatePct}% exit cap`} />
          <Stat label="Net sale proceeds" value={compactUsd(r.sale.netProceeds)} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Loan sizing: down-payment cap {compactUsd(r.loan.byDownPayment)} · LTV cap {compactUsd(r.loan.byLtv)} · DSCR cap {compactUsd(r.loan.byDscr)}</p>
      </Section>

      <Section title="5-year pro forma" preview={`IRR ${pct(r.irrPct, 1)}`}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr className="bg-slate-50"><th className="th">Year</th>{r.proForma.map((y) => <th key={y.year} className="th text-right">{y.year}</th>)}</tr></thead>
            <tbody>
              {([
                ["Gross rent", (y) => y.gpr], ["Vacancy", (y) => -y.vacancyLoss], ["Other income", (y) => y.otherIncome], ["EGI", (y) => y.egi],
                ["Expenses", (y) => -y.opex], ["NOI", (y) => y.noi], ["Debt service", (y) => -y.debtService], ["Cash flow", (y) => y.cashFlow],
              ] as [string, (y: R["proForma"][number]) => number][]).map(([label, f]) => (
                <tr key={label} className={`border-t border-slate-100 ${label === "NOI" || label === "Cash flow" ? "font-semibold" : ""}`}>
                  <td className="td">{label}</td>
                  {r.proForma.map((y) => <td key={y.year} className={`td text-right ${f(y) < 0 ? "text-rose-700" : ""}`}>{usd(f(y))}</td>)}
                </tr>
              ))}
              <tr className="border-t border-slate-100"><td className="td">DSCR</td>{r.proForma.map((y) => <td key={y.year} className="td text-right">{x(y.dscr)}</td>)}</tr>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold"><td className="td">Cash to you</td>{r.cashFlows.slice(1).map((c, i) => <td key={i} className="td text-right">{usd(c)}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">Year 0 cash in {usd(-r.cashFlows[0])}. Final year includes sale: {usd(r.sale.salePrice)} − costs {usd(r.sale.sellingCosts)} − loan {usd(r.sale.loanPayoff)}.</p>
      </Section>

      <Section title="Stress tests" preview={worst ? `worst DSCR ${x(worst.dscr)}` : undefined}>
        <div className="space-y-2">
          {stress.map((s) => (
            <div key={s.name} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
              <div className="min-w-0"><div className="font-semibold">{s.name}</div><div className="text-xs text-slate-500">{s.description}</div></div>
              <div className="shrink-0 text-right text-sm">
                <div className={`font-bold ${s.dscr < 1 ? "text-rose-700" : s.dscr < 1.2 ? "text-amber-700" : "text-emerald-700"}`}>DSCR {x(s.dscr)}</div>
                <div className={`text-xs ${s.irrPct < t ? "text-rose-700" : "text-slate-600"}`}>IRR {pct(s.irrPct, 1)} · NOI {compactUsd(s.noi)}</div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">Loan amount held constant so you see DSCR erosion.</p>
      </Section>

      {isFlorida(deal) ? (
      <Section title="Florida property taxes" preview={`+${usd(r.reassessedTaxes - deal.expenses.taxes)}/yr after sale`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Seller's current taxes" value={usd(deal.expenses.taxes)} />
          <Stat label="After your purchase" value={usd(r.reassessedTaxes)} tone="warn" sub={`${deal.tax.assessmentRatioPct}% of price × ${deal.tax.millage} mills`} />
          <Stat label="Change" value={usd(r.reassessedTaxes - deal.expenses.taxes)} />
        </div>
        <p className="mt-2 text-xs text-slate-500">Florida resets assessed value after a sale. Millage is an approximate county figure — check the TRIM notice.</p>
      </Section>
      ) : (
      <Section title="Property taxes" preview={`${usd(deal.expenses.taxes)}/yr (estimate)`}>
        <p className="text-sm text-slate-700">Outside Florida the app has no local tax rates: taxes are estimated at {deal.tax.millage / 10}% of price ({usd(deal.expenses.taxes)}/yr). Replace with the actual bill; many states also reassess on sale.</p>
      </Section>
      )}

      <Section title="Comps" preview="sales & cap rates"><CompsSummary deal={deal} r={r} /></Section>
      <Section title="Market data" preview="rents & rates with sources"><MarketTable county={deal.county} zip={zip} subjectRents={deal.unitMix} /></Section>
      <Section title="Build cost" preview="replacement cost vs asking"><BuildCostSummary deal={deal} /></Section>
    </div>
  );
}
