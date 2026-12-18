/** New-construction / replacement-cost estimator. All defaults are editable assumptions. */
export type ProductType = "garden" | "midrise";

export interface ConstructionInput {
  product: ProductType;
  units: number;
  avgUnitSf: number;
  efficiencyPct: number; // net rentable / gross building area
  landCostPerUnit: number;
  hardCostPerGsf: number;
  siteWorkPerUnit: number;
  parkingPerUnit: number; // structured parking for mid-rise; surface for garden
  softCostPct: number; // % of hard + site + parking (A&E, permits, impact fees, legal, insurance)
  financingCostPct: number; // construction interest & fees, % of hard+soft
  contingencyPct: number; // % of hard
  developerFeePct: number; // % of total before fee
  depreciationPct: number; // physical/functional obsolescence for an existing (older) asset
}

/**
 * Florida 2025-26 planning-level figures (Tampa/Sarasota metro). Sources for
 * ranges: published RSMeans-style regional indices and public LIHTC cost
 * certifications — treat as editable assumptions, not quotes.
 */
export const CONSTRUCTION_DEFAULTS: Record<ProductType, Omit<ConstructionInput, "units" | "avgUnitSf" | "depreciationPct">> = {
  garden: { product: "garden", efficiencyPct: 85, landCostPerUnit: 30000, hardCostPerGsf: 165, siteWorkPerUnit: 18000, parkingPerUnit: 4000, softCostPct: 18, financingCostPct: 6, contingencyPct: 5, developerFeePct: 4 },
  midrise: { product: "midrise", efficiencyPct: 80, landCostPerUnit: 40000, hardCostPerGsf: 225, siteWorkPerUnit: 10000, parkingPerUnit: 28000, softCostPct: 20, financingCostPct: 7, contingencyPct: 5, developerFeePct: 4 },
};

export interface ConstructionResult {
  grossSf: number;
  land: number;
  hard: number;
  site: number;
  parking: number;
  contingency: number;
  soft: number;
  financing: number;
  developerFee: number;
  total: number;
  totalExLand: number;
  perUnit: number;
  perNetSf: number;
  perGrossSf: number;
  depreciatedReplacementCost: number;
  askingVsReplacementPct: number; // asking / depreciated replacement cost
  askingVsNewPct: number; // asking / full new-construction cost
  verdict: string;
}

export function estimateConstruction(i: ConstructionInput, askingPrice?: number): ConstructionResult {
  const netSf = i.units * i.avgUnitSf;
  const grossSf = netSf / (i.efficiencyPct / 100);
  const land = i.landCostPerUnit * i.units;
  const hard = i.hardCostPerGsf * grossSf;
  const site = i.siteWorkPerUnit * i.units;
  const parking = i.parkingPerUnit * i.units;
  const contingency = hard * (i.contingencyPct / 100);
  const soft = (hard + site + parking) * (i.softCostPct / 100);
  const financing = (hard + site + parking + contingency + soft) * (i.financingCostPct / 100);
  const pre = land + hard + site + parking + contingency + soft + financing;
  const developerFee = (pre - land) * (i.developerFeePct / 100);
  const total = pre + developerFee;
  const totalExLand = total - land;
  const depreciatedReplacementCost = land + totalExLand * (1 - i.depreciationPct / 100);
  const ratio = askingPrice ? (askingPrice / depreciatedReplacementCost) * 100 : NaN;
  const newRatio = askingPrice ? (askingPrice / total) * 100 : NaN;
  let verdict = "Enter an asking price to compare.";
  if (Number.isFinite(ratio)) {
    if (ratio < 70) verdict = "Asking is well below depreciated replacement cost — strong basis; new supply can't compete on price.";
    else if (ratio < 100) verdict = "Asking is below depreciated replacement cost — reasonable basis.";
    else if (ratio < 120) verdict = "Asking is at or slightly above replacement cost — new construction is a competitive threat.";
    else verdict = "Asking exceeds depreciated replacement cost — you are paying a premium over the physical value of an aged asset.";
    verdict += ` Asking is ${Math.round(newRatio)}% of what it would cost to build new today${newRatio < 75 ? " — new supply needs much higher rents to compete." : "."}`;
  }
  return {
    grossSf, land, hard, site, parking, contingency, soft, financing, developerFee, total, totalExLand,
    perUnit: total / i.units,
    perNetSf: total / netSf,
    perGrossSf: total / grossSf,
    depreciatedReplacementCost,
    askingVsReplacementPct: ratio,
    askingVsNewPct: newRatio,
    verdict,
  };
}

/** Rough physical depreciation by age (straight line over a 55-yr life, capped at 60% assuming normal capex). */
export function suggestedDepreciationPct(yearBuilt: number | undefined, now = new Date().getFullYear()): number {
  if (!yearBuilt) return 30;
  const age = Math.max(0, now - yearBuilt);
  return Math.min(60, Math.round((age / 55) * 100));
}
