"use client";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { analyze, maxOffer, stressTests, DealInput, defaultExpenses } from "@/lib/underwriting";
import { useCurrentDeal, zipFromAddress } from "@/lib/useDeal";
import { exampleDeal } from "@/data/exampleDeal";
import { findCounty } from "@/data/florida";
import type { DistressedDeal } from "@/lib/distressed";
import { DealForm } from "@/components/DealForm";
import { ResultsPanel, KeyNumbers } from "@/components/Results";
import { MemoPanel } from "@/components/MemoPanel";
import { Badge } from "@/components/ui";
import { usd } from "@/lib/format";

function fromDistressed(d: DistressedDeal): DealInput {
  const base = exampleDeal();
  const c = findCounty(d.county);
  const units = d.units > 0 ? d.units : 24;
  const one = Math.ceil(units / 2);
  // Starting point: underwrite at the amount owed (typical distressed basis); user edits rents/price.
  const price = d.amountOwed > 0 ? Math.round(d.amountOwed / 1000) * 1000 : base.askingPrice;
  const millage = c?.millage ?? base.tax.millage;
  return {
    ...base,
    name: d.propertyName,
    address: d.address,
    county: c?.key ?? base.county,
    yearBuilt: undefined,
    units,
    unitMix: [
      { type: "1BR/1BA", count: one, rent: 1300, sf: 700 },
      { type: "2BR/1BA", count: units - one, rent: 1550, sf: 925 },
    ],
    askingPrice: price,
    purchasePrice: price,
    ...(d.interestRate && d.interestRate > 0 ? { financing: { ...base.financing, ratePct: d.interestRate } } : {}),
    expenses: defaultExpenses(units, price, millage),
    tax: { ...base.tax, millage },
  };
}

export function Underwrite() {
  const sp = useSearchParams();
  const router = useRouter();
  const [deal, setDeal, ready] = useCurrentDeal();
  const [distressed, setDistressed] = useState<DistressedDeal | null>(null);
  const [savedId, setSavedId] = useState<string | undefined>(undefined);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!ready) return;
    const did = sp.get("distressed");
    const dealId = sp.get("deal");
    if (sp.get("example")) { setDeal(exampleDeal()); setSavedId(undefined); router.replace("/app"); }
    else if (did) fetch(`/api/distressed/${did}`).then((r) => r.json()).then((j) => { if (j.deal) { setDistressed(j.deal); setDeal(fromDistressed(j.deal)); setSavedId(undefined); } });
    else if (dealId) fetch(`/api/deals/${dealId}`).then((r) => r.json()).then((j) => { if (j.deal) { setDeal(j.deal.input); setSavedId(j.deal.id); } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sp]);

  const calc = useMemo(() => {
    try {
      return { r: analyze(deal), m: maxOffer(deal), s: stressTests(deal), err: "" };
    } catch (e) {
      return { r: null, m: null, s: null, err: (e as Error).message };
    }
  }, [deal]);

  const save = async () => {
    const res = await fetch("/api/deals", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: savedId, input: deal, status: distressed ? "lead" : undefined }) });
    const j = await res.json();
    if (j.deal) { setSavedId(j.deal.id); setMsg(`Saved to pipeline · ${new Date().toLocaleTimeString()}`); }
  };

  const zip = zipFromAddress(deal.address);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>{deal.name || "New deal"}</h1>
          <p className="truncate text-sm text-slate-500">{deal.address}{deal.yearBuilt ? ` · built ${deal.yearBuilt}` : ""}</p>
          {distressed && (
            <p className="mt-1 text-xs"><Badge tone="rose">{distressed.caseType}</Badge> Case {distressed.caseNumber} · owed {usd(distressed.amountOwed)} · price set to amount owed; rents are placeholders</p>
          )}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button className="btn-ghost flex-1 sm:flex-none" onClick={() => { setDeal(exampleDeal()); setDistressed(null); setSavedId(undefined); }}>Sample deal</button>
          <button className="btn-primary flex-1 sm:flex-none" onClick={save}>{savedId ? "Update saved" : "Save deal"}</button>
        </div>
      </div>
      {msg && <p className="text-xs text-emerald-700">{msg}</p>}
      {calc.r && calc.m && <KeyNumbers deal={deal} r={calc.r} m={calc.m} />}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="space-y-3 lg:order-1">
          <DealForm deal={deal} onChange={setDeal} />
        </div>
        <div className="space-y-3 lg:order-2">
          {calc.r && calc.m && calc.s ? <><h2 className="px-1 pt-1 text-xs font-bold uppercase tracking-wide text-slate-500 lg:hidden">Details</h2><ResultsPanel deal={deal} r={calc.r} m={calc.m} stress={calc.s} zip={zip} /></> : <p className="text-rose-700">{calc.err}</p>}
          <MemoPanel deal={deal} distressed={distressed} dealId={savedId} />
        </div>
      </div>
    </div>
  );
}
