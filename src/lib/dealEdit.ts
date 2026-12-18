import type { DealInput } from "./underwriting";

export const totalUnits = (d: DealInput) => d.unitMix.reduce((a, u) => a + u.count, 0) || d.units;

export function avgRent(d: DealInput): number {
  const n = totalUnits(d);
  return n ? d.unitMix.reduce((a, u) => a + u.count * u.rent, 0) / n : 0;
}

/** Scale every unit type's rent so the weighted average equals `target` (keeps the mix's spread). */
export function withAvgRent(d: DealInput, target: number): DealInput {
  const cur = avgRent(d);
  if (!(target > 0)) return d;
  if (!cur) return { ...d, unitMix: d.unitMix.map((u) => ({ ...u, rent: target })) };
  const k = target / cur;
  return { ...d, unitMix: d.unitMix.map((u) => ({ ...u, rent: Math.round(u.rent * k) })) };
}

/**
 * Change the unit count: counts are scaled proportionally across the mix (remainder on the
 * largest type) and per-unit-driven expense totals scale with it.
 */
export function withUnits(d: DealInput, n: number): DealInput {
  n = Math.max(1, Math.round(n));
  const cur = totalUnits(d);
  if (n === cur) return d;
  let mix = d.unitMix.length ? d.unitMix : [{ type: "2BR/1BA", count: cur, rent: 1500, sf: 900 }];
  const base = mix.reduce((a, u) => a + u.count, 0) || 1;
  mix = mix.map((u) => ({ ...u, count: Math.floor((u.count / base) * n) }));
  const assigned = mix.reduce((a, u) => a + u.count, 0);
  const big = mix.reduce((bi, u, i) => (u.count > mix[bi].count ? i : bi), 0);
  mix[big] = { ...mix[big], count: mix[big].count + (n - assigned) };
  const k = n / cur;
  const e = d.expenses;
  return {
    ...d,
    units: n,
    unitMix: mix,
    expenses: { ...e, insurance: Math.round(e.insurance * k), utilities: Math.round(e.utilities * k), repairsMaintenance: Math.round(e.repairsMaintenance * k), payroll: Math.round(e.payroll * k), otherExpenses: Math.round(e.otherExpenses * k), taxes: Math.round(e.taxes * k) },
  };
}

/** Changing the asking price moves the purchase price with it unless the user set a different offer. */
export function withAskingPrice(d: DealInput, p: number): DealInput {
  return { ...d, askingPrice: p, purchasePrice: d.purchasePrice === d.askingPrice ? p : d.purchasePrice };
}

export type Verdict = { pass: boolean; label: "PASS" | "FAIL"; reasons: string[] };
export function verdict(d: DealInput, r: { irrPct: number; dscr: number; cashOnCashPct: number }): Verdict {
  const reasons: string[] = [];
  const irrOk = Number.isFinite(r.irrPct) && r.irrPct >= d.targets.targetIrrPct;
  const dscrOk = r.dscr >= d.financing.dscrTarget - 1e-9;
  const cocOk = d.targets.targetCocPct <= 0 || r.cashOnCashPct >= d.targets.targetCocPct;
  if (!irrOk) reasons.push(`IRR below ${d.targets.targetIrrPct}% target`);
  if (!dscrOk) reasons.push(`DSCR below ${d.financing.dscrTarget}x`);
  if (!cocOk) reasons.push(`Cash-on-cash below ${d.targets.targetCocPct}%`);
  const pass = irrOk && dscrOk && cocOk;
  return { pass, label: pass ? "PASS" : "FAIL", reasons };
}
