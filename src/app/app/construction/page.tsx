"use client";
import { useEffect, useState } from "react";
import { Card, NumField, Stat, Assumption, Section, KeyCard } from "@/components/ui";
import { CONSTRUCTION_DEFAULTS, estimateConstruction, suggestedDepreciationPct, ConstructionInput, ProductType } from "@/lib/construction";
import { useCurrentDeal } from "@/lib/useDeal";
import { usd, pct } from "@/lib/format";

export default function ConstructionPage() {
  const [deal, , ready] = useCurrentDeal();
  const [i, setI] = useState<ConstructionInput>({ ...CONSTRUCTION_DEFAULTS.garden, units: 24, avgUnitSf: 812, depreciationPct: 30 });
  const [asking, setAsking] = useState(3_600_000);
  useEffect(() => {
    if (!ready) return;
    const units = deal.unitMix.reduce((a, u) => a + u.count, 0) || deal.units;
    const sf = deal.unitMix.reduce((a, u) => a + u.count * u.sf, 0) / Math.max(1, units);
    setI((p) => ({ ...p, units, avgUnitSf: Math.round(sf), depreciationPct: suggestedDepreciationPct(deal.yearBuilt) }));
    setAsking(deal.askingPrice);
  }, [ready, deal]);
  const set = (k: keyof ConstructionInput, v: number) => setI({ ...i, [k]: v });
  const r = estimateConstruction(i, asking);
  const product = (p: ProductType) => setI({ ...i, ...CONSTRUCTION_DEFAULTS[p] });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>Build cost</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KeyCard label="New build / unit" value={usd(r.perUnit)} sub={i.product === "garden" ? "garden" : "mid-rise"} />
        <KeyCard label="Asking vs new" value={pct(r.askingVsNewPct, 0)} tone={r.askingVsNewPct < 75 ? "good" : r.askingVsNewPct > 100 ? "bad" : undefined} />
        <KeyCard label="Total new cost" value={usd(r.total)} />
        <KeyCard label="Per net SF" value={usd(r.perNetSf)} />
      </div>
      <Card><p className="text-sm">{r.verdict}</p></Card>
      <div className="flex gap-2">
        {(["garden", "midrise"] as ProductType[]).map((p) => (
          <button key={p} className={`flex-1 ${i.product === p ? "btn-primary" : "btn-ghost"}`} onClick={() => product(p)}>{p === "garden" ? "Garden" : "Mid-rise"}</button>
        ))}
      </div>
        <Section title="Assumptions" preview="land, hard & soft costs — editable">
          <div className="mb-2"><Assumption /></div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Units" value={i.units} onChange={(v) => set("units", v)} />
            <NumField label="Avg unit SF (net)" value={i.avgUnitSf} onChange={(v) => set("avgUnitSf", v)} />
            <NumField label="Efficiency (net/gross)" suffix="%" value={i.efficiencyPct} onChange={(v) => set("efficiencyPct", v)} />
            <NumField label="Land / unit" prefix="$" value={i.landCostPerUnit} onChange={(v) => set("landCostPerUnit", v)} />
            <NumField label="Hard cost / gross SF" prefix="$" value={i.hardCostPerGsf} onChange={(v) => set("hardCostPerGsf", v)} />
            <NumField label="Site work / unit" prefix="$" value={i.siteWorkPerUnit} onChange={(v) => set("siteWorkPerUnit", v)} />
            <NumField label="Parking / unit" prefix="$" value={i.parkingPerUnit} onChange={(v) => set("parkingPerUnit", v)} />
            <NumField label="Soft costs" suffix="%" value={i.softCostPct} onChange={(v) => set("softCostPct", v)} hint="A&E, permits, impact fees, legal" />
            <NumField label="Construction financing" suffix="%" value={i.financingCostPct} onChange={(v) => set("financingCostPct", v)} />
            <NumField label="Contingency" suffix="% hard" value={i.contingencyPct} onChange={(v) => set("contingencyPct", v)} />
            <NumField label="Developer fee" suffix="%" value={i.developerFeePct} onChange={(v) => set("developerFeePct", v)} />
            <NumField label="Depreciation of subject" suffix="%" value={i.depreciationPct} onChange={(v) => set("depreciationPct", v)} hint="age-based suggestion; edit" />
            <div className="col-span-2"><NumField label="Asking price to compare" prefix="$" value={asking} onChange={setAsking} /></div>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Default figures are planning-level Florida (Tampa/Sarasota) 2025-26 assumptions, not bids. Replace with local GC pricing.</p>
        </Section>
          <Section title="Full budget" preview={usd(r.total)}>
            <table className="w-full text-sm">
              <tbody>
                {([["Land", r.land], ["Hard costs", r.hard], ["Site work", r.site], ["Parking", r.parking], ["Contingency", r.contingency], ["Soft costs", r.soft], ["Construction financing", r.financing], ["Developer fee", r.developerFee]] as [string, number][]).map(([k, v]) => (
                  <tr key={k} className="border-t border-slate-100"><td className="td">{k}</td><td className="td text-right">{usd(v)}</td><td className="td text-right text-slate-500">{usd(v / i.units)}/unit</td><td className="td text-right text-slate-500">{pct((v / r.total) * 100, 1)}</td></tr>
                ))}
                <tr className="border-t-2 border-slate-200 font-semibold"><td className="td">Total</td><td className="td text-right">{usd(r.total)}</td><td className="td text-right">{usd(r.perUnit)}/unit</td><td className="td" /></tr>
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-slate-500">Gross building area {Math.round(r.grossSf).toLocaleString()} SF. Depreciated replacement cost = land + (cost ex-land × (1 − {i.depreciationPct}%)).</p>
          </Section>
    </div>
  );
}
