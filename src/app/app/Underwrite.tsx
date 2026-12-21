"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { analyze, maxOffer, stressTests, DealInput, isFlorida } from "@/lib/underwriting";
import { dealFromLead, isOriginalLoanAmount } from "@/lib/leadDeal";
import { fullAddressKey, type FlParcel } from "@/lib/parcels";
import { stateFromAddress } from "@/lib/distressed";
import { useCurrentDeal, zipFromAddress } from "@/lib/useDeal";
import { exampleDeal } from "@/data/exampleDeal";
import type { DistressedDeal } from "@/lib/distressed";
import { DealForm } from "@/components/DealForm";
import { ResultsPanel, KeyNumbers } from "@/components/Results";
import { MemoPanel } from "@/components/MemoPanel";
import { Badge } from "@/components/ui";
import { usd } from "@/lib/format";

/** Open a lead: build the deal from its real facts, adding the Florida property record when there is one. */
async function openLead(lead: DistressedDeal): Promise<DealInput> {
  let parcel: FlParcel | null = null;
  if (isFlorida({ state: lead.state || stateFromAddress(lead.address) }) && (lead.ownerParcelId || fullAddressKey(lead.address))) {
    try {
      const r = await fetch(`/api/parcels/lookup?address=${encodeURIComponent(lead.address)}&id=${encodeURIComponent(lead.ownerParcelId ?? "")}`);
      if (r.ok) parcel = (await r.json()).parcel;
    } catch { /* no record: build from the lead alone */ }
  }
  return dealFromLead(lead, parcel);
}

/** Today's market rates next to the loan rate the deal assumes. */
function RatesStrip({ rate }: { rate: number }) {
  const [rates, setRates] = useState<{ label: string; value: number; asOf: string }[]>([]);
  useEffect(() => { fetch("/api/rates").then((r) => r.json()).then((j) => setRates(j.rates ?? [])).catch(() => {}); }, []);
  if (!rates.length) return null;
  return (
    <p className="px-1 text-xs text-slate-500">
      Your loan rate: <strong>{rate}%</strong> · Today: {rates.map((r) => `${r.label} ${r.value.toFixed(2)}%`).join(" · ")} (FRED, {rates[0].asOf})
    </p>
  );
}

export function Underwrite() {
  const sp = useSearchParams();
  const router = useRouter();
  const [deal, setDeal, ready] = useCurrentDeal();
  const [distressed, setDistressed] = useState<DistressedDeal | null>(null);
  const [savedId, setSavedId] = useState<string | undefined>(undefined);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(() => !!(sp.get("distressed") || sp.get("deal")));

  useEffect(() => {
    if (!ready) return;
    const done = () => setLoading(false);
    const did = sp.get("distressed");
    const dealId = sp.get("deal");
    if (sp.get("example")) { setDeal(exampleDeal()); setSavedId(undefined); router.replace("/app"); }
    else if (did) fetch(`/api/distressed/${did}`).then((r) => r.json()).then(async (j) => { if (j.deal) { const d = await openLead(j.deal); setDistressed(j.deal); setDeal(d); setSavedId(undefined); } }).finally(done);
    else if (dealId) fetch(`/api/deals/${dealId}`).then((r) => r.json()).then((j) => { if (j.deal) { setDeal(j.deal.input); setSavedId(j.deal.id); } }).finally(done);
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
    if (j.deal) { setSavedId(j.deal.id); setMsg(`Saved to My deals · ${new Date().toLocaleTimeString()}`); }
  };

  const zip = zipFromAddress(deal.address);
  if (loading) return <p className="p-6 text-center text-lg text-slate-500">Loading the deal…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>{deal.name || "New deal"}</h1>
          <p className="truncate text-sm text-slate-500">{deal.address}{deal.yearBuilt ? ` · built ${deal.yearBuilt}` : ""}</p>
          {distressed && (
            <p className="mt-1 text-xs">
              {distressed.caseType === "maturing-loan" ? (
                <><Badge tone="amber">maturing loan</Badge> {distressed.lender || "Lender n/a"} · {isOriginalLoanAmount(distressed.loanSource) ? "original loan" : "balance"} {usd(distressed.amountOwed)}{distressed.maturityDate ? ` · matures ${distressed.maturityDate}` : ""}</>
              ) : (
                <><Badge tone="rose">{distressed.caseType}</Badge> Case {distressed.caseNumber} · owed {usd(distressed.amountOwed)}</>
              )}
            </p>
          )}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button className="btn-ghost flex-1 sm:flex-none" onClick={() => { setDeal(exampleDeal()); setDistressed(null); setSavedId(undefined); }}>Sample deal</button>
          <button className="btn-primary flex-1 sm:flex-none" onClick={save}>{savedId ? "Update saved" : "Save deal"}</button>
        </div>
      </div>
      {msg && <p className="text-sm text-emerald-700">{msg} · <Link className="font-semibold underline" href="/app/deals">Open My deals</Link></p>}
      {!distressed && /\(example\)/.test(deal.name) && (
        <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">This is a sample deal. Pick a lead on the <Link className="font-semibold underline" href="/app/distressed">Leads</Link> tab, or type any address below to analyze your own.</p>
      )}
      {calc.r && calc.m && <KeyNumbers deal={deal} r={calc.r} m={calc.m} />}
      {deal.dataNotes?.length ? (
        <details className="card p-3 text-sm text-slate-700" open>
          <summary className="cursor-pointer font-semibold">What&apos;s estimated ({deal.dataNotes.length}) — replace with real figures before you make an offer</summary>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">{deal.dataNotes.map((n) => <li key={n}>{n}</li>)}</ul>
        </details>
      ) : null}
      <RatesStrip rate={deal.financing.ratePct} />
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
