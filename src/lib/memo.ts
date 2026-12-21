import type { DealInput, Results, MaxOffer, StressResult } from "./underwriting";
import { floridaReassessedTaxes, isFlorida, sizeLoan } from "./underwriting";
import { isOriginalLoanAmount, type LeadContext } from "./leadDeal";
import { usd, pct, x } from "./format";

export interface MemoContext {
  deal: DealInput;
  results: Results;
  maxOffer: MaxOffer;
  stress: StressResult[];
  market?: Record<string, unknown>;
  distressed?: LeadContext | null;
}

/** Compact numeric facts for the LLM (keeps prompt ~1–1.5k tokens). */
export function memoFacts(c: MemoContext) {
  const { deal: d, results: r, maxOffer: m } = c;
  return {
    property: { name: d.name, address: d.address, state: d.state || "FL", county: d.county, yearBuilt: d.yearBuilt, units: r.proForma.length ? d.unitMix.reduce((a, u) => a + u.count, 0) : d.units, unitMix: d.unitMix, totalSf: r.totalSf },
    pricing: { asking: d.askingPrice, purchase: d.purchasePrice, perUnit: Math.round(r.pricePerUnit), perSf: Math.round(r.pricePerSf), grm: +r.grm.toFixed(2) },
    operations: { gpr: Math.round(r.gpr), vacancyPct: d.vacancyPct, egi: Math.round(r.egi), opex: Math.round(r.opex), expenseRatioPct: +r.expenseRatioPct.toFixed(1), noi: Math.round(r.noi), stabilizedNoi: Math.round(r.stabilizedNoi), opexBreakdown: Object.fromEntries(Object.entries(r.opexBreakdown).map(([k, v]) => [k, Math.round(v)])) },
    returns: { goingInCapPct: +r.goingInCapPct.toFixed(2), stabilizedCapPct: +r.stabilizedCapPct.toFixed(2), yieldOnCostPct: +r.yieldOnCostPct.toFixed(2), cashOnCashPct: +r.cashOnCashPct.toFixed(2), irrPct: +r.irrPct.toFixed(2), equityMultiple: +r.equityMultiple.toFixed(2), equityRequired: Math.round(r.equityRequired) },
    debt: { loan: Math.round(r.loan.loanAmount), constraint: r.loan.constraint, ratePct: d.financing.ratePct, dscr: +r.dscr.toFixed(2), debtYieldPct: +r.debtYieldPct.toFixed(2), breakevenOccPct: +r.breakevenOccupancyPct.toFixed(1) },
    valueAdd: { renoPerUnit: d.valueAdd.renoPerUnit, rentLiftPerUnit: d.valueAdd.rentLiftPerUnit, refi: r.refi ? { year: r.refi.year, cashOut: Math.round(r.refi.cashOut) } : null },
    exit: { year: r.sale.year, exitCapPct: d.assumptions.exitCapRatePct, salePrice: Math.round(r.sale.salePrice) },
    propertyTax: isFlorida(d)
      ? { rules: "Florida: assessed value resets on sale", currentTaxes: d.expenses.taxes, reassessedAtPrice: Math.round(r.reassessedTaxes), millage: d.tax.millage }
      : { rules: "outside Florida: placeholder estimate, no local rate known", estimatedTaxes: d.expenses.taxes, ratePctOfPrice: d.tax.millage / 10 },
    estimatesAndPlaceholders: d.dataNotes ?? [],
    maxOffer: { price: m.price, perUnit: Math.round(m.pricePerUnit), binding: m.bindingTarget, vsAskingPct: +m.vsAskingPct.toFixed(1), targetIrrPct: d.targets.targetIrrPct },
    stress: c.stress.map((s) => ({ name: s.name, noi: Math.round(s.noi), dscr: +s.dscr.toFixed(2), cocPct: +s.cocPct.toFixed(2), irrPct: Number.isFinite(s.irrPct) ? +s.irrPct.toFixed(2) : null })),
    market: c.market ?? null,
    distressed: c.distressed ?? null,
  };
}

const SKIP = "\u0000";

const SECTIONS = `Use markdown with these sections exactly:
## Summary
## Key Numbers
## Risks
## Offer Strategy
## LOI Bullet Points`;

/** The analyst's instructions; Florida-specific risks only for Florida properties. */
export function systemPrompt(state?: string): string {
  const fl = isFlorida({ state });
  const where = fl ? "in Florida" : `in ${state}`;
  const risks = fl
    ? "Call out Florida-specific risks (insurance, property-tax reassessment on sale, hurricane/flood, condo-style special assessments if relevant, aging 1970s-80s systems)."
    : `This property is in ${state}, not Florida: do not mention Florida rules, millage or Florida insurance. Taxes and insurance are placeholder estimates; say so and tell the reader to get the actual bills.`;
  return `You are a senior multifamily acquisitions analyst ${where}. Write a concise, numbers-driven investment memo for an apartment deal using ONLY the facts provided (do not invent comps or data). ${SECTIONS}
Be direct. ${risks} Every item in estimatesAndPlaceholders is an estimate, not a fact about the property: list them in the Summary. If distressed.caseType is "maturing-loan", the property is NOT in foreclosure: it has a loan maturing on distressed.maturityDate (filingDate is the loan's origination date); do not mention courts. In Offer Strategy reference the computed max offer and stress tests. LOI bullets should be ready to paste (price, earnest money, due diligence period, financing contingency, closing timeline, seller deliverables). Under 450 words. End with: "Not investment advice."`;
}
/** Florida version, kept for existing imports. */
export const SYSTEM_PROMPT = systemPrompt("FL");

export function buildMessages(c: MemoContext) {
  return [
    { role: "system" as const, content: systemPrompt(c.deal.state) },
    { role: "user" as const, content: `Deal facts (JSON):\n${JSON.stringify(memoFacts(c))}` },
  ];
}

/** Deterministic fallback memo — used when no LLM key is configured or the call fails. */
export function templateMemo(c: MemoContext): string {
  const { deal: d, results: r, maxOffer: m, stress } = c;
  const units = d.unitMix.reduce((a, u) => a + u.count, 0) || d.units;
  const worst = [...stress].filter((s) => s.name !== "Base case" && s.name !== "All combined").sort((a, b) => a.dscr - b.dscr)[0];
  const combined = stress.find((s) => s.name === "All combined");
  const meetsTarget = Number.isFinite(r.irrPct) && r.irrPct >= d.targets.targetIrrPct;
  const taxJump = r.reassessedTaxes - d.expenses.taxes;
  const offer = m.price > 0 ? m.price : d.purchasePrice * 0.85;
  const em = Math.round((offer * 0.01) / 5000) * 5000 || 25000;
  // Loan at the offer price (not the asking price), with taxes reset to that price as Florida does after a sale.
  // A sale never earns a lower tax bill here: the reset can only raise taxes, so a lower price cannot mean a bigger loan.
  const offerTaxRise = Math.max(0, floridaReassessedTaxes(offer, d.tax) - d.expenses.taxes);
  const offerLoan = sizeLoan(offer, r.noi - offerTaxRise, d.financing);
  const fl = isFlorida(d);
  const lead = c.distressed;
  const maturing = lead?.caseType === "maturing-loan";
  const estimated = (d.dataNotes?.length ?? 0) > 0;
  const leadLine = !lead ? SKIP : maturing
    ? `**Loan maturing ${lead.maturityDate || "date n/a"}:** ${isOriginalLoanAmount(lead.loanSource) ? "original loan amount" : "balance"} ${usd(lead.amountOwed)} with ${lead.lender || "lender n/a"}${lead.filingDate ? `, originated ${lead.filingDate}` : ""}${lead.existingRatePct ? ` at ${lead.existingRatePct}%` : ""} (${lead.loanSource || "loan file"}). The owner must refinance or sell before maturity.`
    : `**${lead.caseType} case ${lead.caseNumber}:** ${lead.lender || "lender n/a"}, ${usd(lead.amountOwed)} owed, filed ${lead.filingDate || "n/a"}.`;
  const lines = [
    `## Summary`,
    `${d.name || "Subject property"} — ${units} units${d.yearBuilt ? `, built ${d.yearBuilt}` : ""}, ${d.address || "address TBD"}. ${estimated ? "Modelled at" : "Asking"} ${usd(d.askingPrice)} (${usd(d.askingPrice / units)}/unit). In-place NOI of ${usd(r.noi)} gives a **${pct(r.goingInCapPct)} going-in cap**; after a ${usd(d.valueAdd.renoPerUnit)}/unit renovation adding ${usd(d.valueAdd.rentLiftPerUnit)}/mo per unit, stabilized NOI is ${usd(r.stabilizedNoi)} (${pct(r.stabilizedCapPct)} on price, ${pct(r.yieldOnCostPct)} yield on cost). At the purchase price the ${d.assumptions.holdYears}-year levered IRR is **${pct(r.irrPct)}** with a ${x(r.equityMultiple)} equity multiple — ${meetsTarget ? "meets" : "below"} the ${d.targets.targetIrrPct}% target.`,
    lead ? `` : SKIP,
    leadLine,
    estimated ? `` : SKIP,
    estimated ? `**Estimates, not facts about this property:**` : SKIP,
    ...(d.dataNotes ?? []).map((n) => `- ${n}`),
    ``,
    `## Key Numbers`,
    `- Loan ${usd(r.loan.loanAmount)} (${r.loan.constraint}-constrained) at ${d.financing.ratePct}% → DSCR ${x(r.dscr)}, debt yield ${pct(r.debtYieldPct)}`,
    `- Equity required ${usd(r.equityRequired)}; year-1 cash-on-cash ${pct(r.cashOnCashPct)}`,
    `- Expense ratio ${pct(r.expenseRatioPct, 1)}; breakeven occupancy ${pct(r.breakevenOccupancyPct, 1)}`,
    r.refi ? `- Year-${r.refi.year} refi cash-out ${usd(r.refi.cashOut)} at ${usd(r.refi.value)} value` : `- No refinance modeled`,
    `- Exit year ${r.sale.year} at ${d.assumptions.exitCapRatePct}% cap: ${usd(r.sale.salePrice)}`,
    `- **Max offer for ${d.targets.targetIrrPct}% IRR: ${usd(m.price)}** (${usd(m.pricePerUnit)}/unit, ${pct(m.vsAskingPct, 1)} vs asking; binding: ${m.bindingTarget})`,
    ``,
    `## Risks`,
    !fl
      ? `- **Property taxes:** estimated at ${d.tax.millage / 10}% of price (${usd(d.expenses.taxes)}/yr), a placeholder. Get the actual bill and check whether ${d.state} reassesses on sale.`
      : Math.abs(taxJump) < 1
        ? `- **Property taxes:** modelled at the post-sale level (~${usd(r.reassessedTaxes)}/yr at ${d.tax.millage} mills, Florida resets assessed value on sale). Get the seller's current bill.`
        : `- **Property-tax reassessment:** Florida resets assessed value after a sale. At ${d.tax.millage} mills taxes move from ${usd(d.expenses.taxes)} to ~${usd(r.reassessedTaxes)} (${taxJump >= 0 ? "+" : ""}${usd(taxJump)}/yr).`,
    `- **Insurance:** a 30% premium increase cuts NOI by ${usd(-(stress.find((s) => s.name === "Insurance +30%")?.deltaNoi ?? 0))}. ${fl ? "Get wind/flood quotes during due diligence; check roof age and flood zone." : "The premium is a placeholder: get quotes during due diligence."}`,
    worst ? `- **Most sensitive single shock:** ${worst.name} drops DSCR to ${x(worst.dscr)} and IRR to ${pct(worst.irrPct)}.` : SKIP,
    combined ? `- **All shocks combined:** DSCR ${x(combined.dscr)}, IRR ${pct(combined.irrPct)} — ${combined.dscr < 1 ? "the deal would not cover debt service" : "still covers debt service"}.` : SKIP,
    d.yearBuilt && d.yearBuilt < 1995 ? `- **Vintage ${d.yearBuilt}:** budget for plumbing (polybutylene/cast iron), electrical panels, roofs and HVAC beyond cosmetic renovation.` : SKIP,
    `- Rent-lift execution risk: premiums assumed ${usd(d.valueAdd.rentLiftPerUnit)}/mo; verify against renovated comps.`,
    !lead ? SKIP : maturing
      ? `- **Loan maturity:** the ${usd(lead.amountOwed)} loan matures ${lead.maturityDate || "soon"}. If the owner cannot refinance at today's rates, expect a sale, an extension or a default; confirm the payoff and any prepayment terms.`
      : `- **Distressed situation:** ${lead.caseType} case ${lead.caseNumber} (${lead.lender || "lender n/a"}, ${usd(lead.amountOwed)} owed, filed ${lead.filingDate || "n/a"}). Title, liens and timing risk; deal may go through the court or a note sale.`,
    ``,
    `## Offer Strategy`,
    meetsTarget
      ? `- Asking already clears the ${d.targets.targetIrrPct}% IRR target; open near ${usd(Math.min(d.askingPrice, offer) * 0.95)} and leave room up to ${usd(Math.min(offer, d.askingPrice))}.`
      : `- Open at ~${usd(offer * 0.95)} and walk away above ${usd(offer)} (the price that still returns ${d.targets.targetIrrPct}%${fl ? " after Florida tax reassessment" : ""}).`,
    `- Justify the price with the reassessed tax bill, insurance quotes and capex; ask for T-12 and rent roll before hard money.`,
    !lead ? `- Ask about seller financing or assumable debt to bridge the gap to asking.`
      : maturing ? `- Contact the owner before the ${lead.maturityDate || "maturity"} deadline: a refinance gap can make a sale attractive. Ask the servicer about assuming or buying the note.`
      : `- Approach the lender/servicer directly (note purchase or short sale) as well as the owner; time the offer around the court calendar.`,
    ``,
    `## LOI Bullet Points`,
    `- Purchase price: ${usd(offer)} (${usd(offer / units)}/unit)`,
    `- Earnest money: ${usd(em)} deposited within 3 business days of PSA execution, refundable through due diligence`,
    `- Due diligence: 30 days from receipt of T-12, rent roll, leases, service contracts, 3 years of tax and insurance bills`,
    `- Financing contingency: 45 days; agency/bank loan ~${usd(offerLoan.loanAmount)} (~${pct((offerLoan.loanAmount / offer) * 100, 0)} LTV at this price)`,
    `- Closing: 60 days after PSA execution (or 15 days after loan approval)`,
    `- Seller to deliver: estoppels, property condition disclosures, roof/wind-mitigation reports, flood elevation certificate`,
    ``,
    `_Not investment advice._`,
  ];
  return lines.filter((l) => l !== SKIP).join("\n");
}
