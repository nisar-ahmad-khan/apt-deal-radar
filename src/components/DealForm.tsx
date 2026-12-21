"use client";
import type { DealInput, UnitType } from "@/lib/underwriting";
import { defaultExpenses, floridaReassessedTaxes, isFlorida, otherStateTax, OTHER_STATE_DEFAULTS, FLORIDA_DEFAULTS } from "@/lib/underwriting";
import { stateFromAddress } from "@/lib/distressed";
import { FL_COUNTIES, MILLAGE_SOURCE } from "@/data/florida";
import { NumField, TextField, Assumption, Section } from "./ui";
import { ReactNode, useEffect, useRef, useState } from "react";
import { avgRent, totalUnits, withAvgRent, withUnits, withAskingPrice } from "@/lib/dealEdit";
import { applyParcel, estimatedCurrentTaxes, fullAddressKey, type FlParcel } from "@/lib/parcels";

function Sub({ title, right, children }: { title: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="border-b border-slate-100 pb-4 last:border-0">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h3>{right}</div>
      {children}
    </div>
  );
}
import { usd } from "@/lib/format";
import { XIcon } from "@/components/Icons";

export function AdvancedFields({ deal, onChange }: { deal: DealInput; onChange: (d: DealInput) => void }) {
  const set = <K extends keyof DealInput>(k: K, v: DealInput[K]) => onChange({ ...deal, [k]: v });
  const setE = (k: keyof DealInput["expenses"], v: number) => onChange({ ...deal, expenses: { ...deal.expenses, [k]: v } });
  const setF = (k: keyof DealInput["financing"], v: number) => onChange({ ...deal, financing: { ...deal.financing, [k]: v } });
  const setV = (k: keyof DealInput["valueAdd"], v: number) => onChange({ ...deal, valueAdd: { ...deal.valueAdd, [k]: v } });
  const setA = (k: keyof DealInput["assumptions"], v: number) => onChange({ ...deal, assumptions: { ...deal.assumptions, [k]: v } });
  const setT = (k: keyof DealInput["targets"], v: number) => onChange({ ...deal, targets: { ...deal.targets, [k]: v } });
  const setMix = (i: number, patch: Partial<UnitType>) => {
    const unitMix = deal.unitMix.map((u, j) => (j === i ? { ...u, ...patch } : u));
    onChange({ ...deal, unitMix, units: unitMix.reduce((a, u) => a + u.count, 0) });
  };
  const units = deal.unitMix.reduce((a, u) => a + u.count, 0) || deal.units;
  const reassessed = floridaReassessedTaxes(deal.purchasePrice, deal.tax);

  return (
    <div className="space-y-4">
      <Sub title="Property">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><TextField label="Property name" value={deal.name} onChange={(v) => set("name", v)} /></div>
          <NumField label="Year built" value={deal.yearBuilt ?? 0} onChange={(v) => set("yearBuilt", v)} />
          <NumField label="Your offer price" prefix="$" value={deal.purchasePrice} onChange={(v) => set("purchasePrice", v)} hint="defaults to asking" />
        </div>
      </Sub>

      <Sub title={`Unit mix & current rents · ${units} units`} right={<button className="text-xs font-semibold text-sky-700" onClick={() => onChange({ ...deal, unitMix: [...deal.unitMix, { type: "3BR/2BA", count: 0, rent: 1900, sf: 1100 }] })}>+ add type</button>}>
        <div className="space-y-2">
          <div className="grid grid-cols-[1.3fr_0.7fr_1fr_0.8fr_auto] gap-2 text-[11px] font-medium text-slate-500"><span>Type</span><span>Count</span><span>Rent/mo</span><span>Avg SF</span><span /></div>
          {deal.unitMix.map((u, i) => (
            <div key={i} className="grid grid-cols-[1.3fr_0.7fr_1fr_0.8fr_auto] items-center gap-2">
              <input className="input" value={u.type} onChange={(e) => setMix(i, { type: e.target.value })} />
              <input className="input" type="number" value={u.count} onChange={(e) => setMix(i, { count: Number(e.target.value) })} />
              <input className="input" type="number" value={u.rent} onChange={(e) => setMix(i, { rent: Number(e.target.value) })} />
              <input className="input" type="number" value={u.sf} onChange={(e) => setMix(i, { sf: Number(e.target.value) })} />
              <button aria-label="remove" className="flex h-9 w-9 items-center justify-center text-slate-400 hover:text-rose-600" onClick={() => onChange({ ...deal, unitMix: deal.unitMix.filter((_, j) => j !== i) })}><XIcon size={16} /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <NumField label="Other income / unit / mo" prefix="$" value={deal.otherIncomeMonthlyPerUnit} onChange={(v) => set("otherIncomeMonthlyPerUnit", v)} hint="laundry, pet, RUBS, fees" />
          <NumField label="Vacancy & credit loss" suffix="%" value={deal.vacancyPct} onChange={(v) => set("vacancyPct", v)} />
        </div>
      </Sub>

      <Sub title="Operating expenses (annual)" right={<button className="text-xs font-semibold text-sky-700" onClick={() => onChange({ ...deal, expenses: defaultExpenses(units, deal.purchasePrice, deal.tax.millage) })}>reset to FL defaults</button>}>
        <p className="mb-2 text-[11px] text-slate-500"><Assumption /> Florida defaults per unit: insurance $1,900, utilities $1,100, R&amp;M $950, payroll $1,200, other $650, reserves $300; management 6% of EGI.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumField label="Property taxes (current)" prefix="$" value={deal.expenses.taxes} onChange={(v) => setE("taxes", v)} hint={`reassessed at price ≈ ${usd(reassessed)}`} />
          <NumField label="Insurance" prefix="$" value={deal.expenses.insurance} onChange={(v) => setE("insurance", v)} hint={`${usd(deal.expenses.insurance / units)}/unit`} />
          <NumField label="Utilities" prefix="$" value={deal.expenses.utilities} onChange={(v) => setE("utilities", v)} />
          <NumField label="Repairs & maint." prefix="$" value={deal.expenses.repairsMaintenance} onChange={(v) => setE("repairsMaintenance", v)} />
          <NumField label="Payroll" prefix="$" value={deal.expenses.payroll} onChange={(v) => setE("payroll", v)} />
          <NumField label="Other / admin" prefix="$" value={deal.expenses.otherExpenses} onChange={(v) => setE("otherExpenses", v)} />
          <NumField label="Reserves / unit" prefix="$" value={deal.expenses.reservesPerUnit} onChange={(v) => setE("reservesPerUnit", v)} />
          <NumField label="Management" suffix="% EGI" value={deal.expenses.mgmtPct} onChange={(v) => setE("mgmtPct", v)} />
          <NumField label="Millage (mills)" value={deal.tax.millage} onChange={(v) => onChange({ ...deal, tax: { ...deal.tax, millage: v } })} hint={MILLAGE_SOURCE.split(".")[0]} />
          <NumField label="Assessed % of price" suffix="%" value={deal.tax.assessmentRatioPct} onChange={(v) => onChange({ ...deal, tax: { ...deal.tax, assessmentRatioPct: v } })} hint="FL just value ≈ 85% of sale" />
        </div>
      </Sub>

      <Sub title="Financing">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumField label="Down payment" suffix="%" value={deal.financing.downPct} onChange={(v) => setF("downPct", v)} />
          <NumField label="Interest rate" suffix="%" step={0.125} value={deal.financing.ratePct} onChange={(v) => setF("ratePct", v)} />
          <NumField label="Amortization (0 = IO)" suffix="yrs" value={deal.financing.amortYears} onChange={(v) => setF("amortYears", v)} />
          <NumField label="Term" suffix="yrs" value={deal.financing.termYears} onChange={(v) => setF("termYears", v)} />
          <NumField label="Max LTV" suffix="%" value={deal.financing.maxLtvPct} onChange={(v) => setF("maxLtvPct", v)} />
          <NumField label="DSCR target" suffix="x" step={0.05} value={deal.financing.dscrTarget} onChange={(v) => setF("dscrTarget", v)} />
          <NumField label="Loan fees" suffix="%" value={deal.financing.loanFeesPct} onChange={(v) => setF("loanFeesPct", v)} />
          <NumField label="Closing costs" suffix="%" value={deal.assumptions.closingCostsPct} onChange={(v) => setA("closingCostsPct", v)} />
        </div>
      </Sub>

      <Sub title="Value-add & refi">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumField label="Renovation / unit" prefix="$" value={deal.valueAdd.renoPerUnit} onChange={(v) => setV("renoPerUnit", v)} />
          <NumField label="Rent lift / unit / mo" prefix="$" value={deal.valueAdd.rentLiftPerUnit} onChange={(v) => setV("rentLiftPerUnit", v)} />
          <NumField label="Months to renovate" value={deal.valueAdd.renoMonths} onChange={(v) => setV("renoMonths", v)} />
          <NumField label="Refi at end of year (0 = none)" value={deal.valueAdd.refiYear} onChange={(v) => setV("refiYear", v)} />
          <NumField label="Refi LTV" suffix="%" value={deal.valueAdd.refiLtvPct} onChange={(v) => setV("refiLtvPct", v)} />
          <NumField label="Refi rate" suffix="%" step={0.125} value={deal.valueAdd.refiRatePct} onChange={(v) => setV("refiRatePct", v)} />
          <NumField label="Refi valuation cap" suffix="%" step={0.05} value={deal.valueAdd.refiCapRatePct} onChange={(v) => setV("refiCapRatePct", v)} />
        </div>
      </Sub>

      <Sub title="Hold, exit & targets">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumField label="Rent growth" suffix="%/yr" value={deal.assumptions.rentGrowthPct} onChange={(v) => setA("rentGrowthPct", v)} />
          <NumField label="Expense growth" suffix="%/yr" value={deal.assumptions.expenseGrowthPct} onChange={(v) => setA("expenseGrowthPct", v)} />
          <NumField label="Hold" suffix="yrs" value={deal.assumptions.holdYears} onChange={(v) => setA("holdYears", Math.max(1, Math.min(15, Math.round(v))))} />
          <NumField label="Exit cap rate" suffix="%" step={0.05} value={deal.assumptions.exitCapRatePct} onChange={(v) => setA("exitCapRatePct", v)} />
          <NumField label="Selling costs" suffix="%" value={deal.assumptions.sellingCostsPct} onChange={(v) => setA("sellingCostsPct", v)} />
          <NumField label="Target IRR" suffix="%" value={deal.targets.targetIrrPct} onChange={(v) => setT("targetIrrPct", v)} />
          <NumField label="Target cash-on-cash (0 = off)" suffix="%" value={deal.targets.targetCocPct} onChange={(v) => setT("targetCocPct", v)} />
        </div>
      </Sub>
    </div>
  );
}

/**
 * When the user types an address that matches an apartment property in the Florida property roll, fill in its name,
 * year built, county, units and current tax bill (once per address, so they can still overwrite them afterwards).
 * Deals loaded by the app (a lead, a saved deal) are never changed: only typing triggers a lookup.
 */
function useParcelAutofill(deal: DealInput, onChange: (d: DealInput) => void) {
  const [parcel, setParcel] = useState<FlParcel | null>(null);
  const [typedKey, setTypedKey] = useState("");
  const latest = useRef({ deal, onChange });
  latest.current = { deal, onChange };
  const applied = useRef("");
  const key = fullAddressKey(deal.address);
  useEffect(() => { if (key !== applied.current) setParcel(null); }, [key]);
  useEffect(() => {
    if (!typedKey || typedKey === applied.current) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/parcels/lookup?address=${encodeURIComponent(latest.current.deal.address)}`, { signal: ctl.signal });
        const p: FlParcel | null = res.ok ? (await res.json()).parcel : null;
        applied.current = typedKey;
        setParcel(p);
        if (p) latest.current.onChange(applyParcel(latest.current.deal, p));
      } catch { /* offline or aborted: leave the form as typed */ }
    }, 600);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [typedKey]);
  return { parcel, addressTyped: (address: string) => setTypedKey(fullAddressKey(address)) };
}

/** Typing an address in another state switches the deal off Florida's tax rules (and back). */
function withAddress(d: DealInput, address: string): DealInput {
  const st = stateFromAddress(address);
  if (!st || st === (d.state || "FL")) return { ...d, address };
  if (st === "FL") {
    const c = FL_COUNTIES.find((x) => x.key === d.county) ?? FL_COUNTIES[0];
    return { ...d, address, state: "FL", county: c.key, tax: { millage: c.millage, assessmentRatioPct: FLORIDA_DEFAULTS.assessmentRatioPct } };
  }
  return { ...d, address, state: st, tax: otherStateTax(), expenses: { ...d.expenses, taxes: Math.round((d.purchasePrice * OTHER_STATE_DEFAULTS.taxRatePct) / 100) } };
}

export function EssentialsForm({ deal, onChange }: { deal: DealInput; onChange: (d: DealInput) => void }) {
  const { parcel, addressTyped } = useParcelAutofill(deal, onChange);
  const tax = parcel ? estimatedCurrentTaxes(parcel, deal.tax.millage) : null;
  return (
    <div className="card p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <TextField label="Address (with ZIP)" value={deal.address} onChange={(v) => { onChange(withAddress(deal, v)); addressTyped(v); }} />
          {parcel && (
            <p className="mt-1 text-xs text-slate-500">
              Filled from the Florida {parcel.rollYear.slice(0, 4)} property roll: {parcel.units} units, built {parcel.yearBuilt ?? "n/a"}
              {tax ? `, est. current taxes ${usd(tax)}/yr` : ""}. Owner: {parcel.ownerName}
              {parcel.lastSalePrice && parcel.lastSaleYear ? ` (last sale ${usd(parcel.lastSalePrice)} in ${parcel.lastSaleYear})` : ""}.
            </p>
          )}
        </div>
        {!isFlorida(deal) ? (
          <NumField label={`Property taxes (${deal.state}, est.)`} prefix="$" value={deal.expenses.taxes} onChange={(v) => onChange({ ...deal, expenses: { ...deal.expenses, taxes: v } })} />
        ) : (
        <label className="block">
          <span className="label">County</span>
          <select className="input" value={deal.county} onChange={(e) => {
            const c = FL_COUNTIES.find((x) => x.key === e.target.value)!;
            onChange({ ...deal, county: c.key, tax: { ...deal.tax, millage: c.millage } });
          }}>
            {FL_COUNTIES.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
        </label>
        )}
        <NumField label="Units" value={totalUnits(deal)} onChange={(v) => v > 0 && onChange(withUnits(deal, v))} min={1} />
        <NumField label="Asking price" prefix="$" value={deal.askingPrice} onChange={(v) => onChange(withAskingPrice(deal, v))} />
        <NumField label="Avg rent / unit" prefix="$" value={Math.round(avgRent(deal))} onChange={(v) => v > 0 && onChange(withAvgRent(deal, v))} />
        <NumField label="Down payment" suffix="%" value={deal.financing.downPct} onChange={(v) => onChange({ ...deal, financing: { ...deal.financing, downPct: v } })} />
        <NumField label="Interest rate" suffix="%" step={0.125} value={deal.financing.ratePct} onChange={(v) => onChange({ ...deal, financing: { ...deal.financing, ratePct: v } })} />
      </div>
    </div>
  );
}

export function DealForm({ deal, onChange }: { deal: DealInput; onChange: (d: DealInput) => void }) {
  return (
    <div className="space-y-3">
      <EssentialsForm deal={deal} onChange={onChange} />
      <Section title="Advanced assumptions" preview="unit mix, expenses, loan, value-add, exit">
        <AdvancedFields deal={deal} onChange={onChange} />
      </Section>
    </div>
  );
}
