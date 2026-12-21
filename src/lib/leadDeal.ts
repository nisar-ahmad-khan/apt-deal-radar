import type { DealInput } from "./underwriting";
import { analyze, defaultExpenses, isFlorida, otherStateTax, OTHER_STATE_DEFAULTS } from "./underwriting";
import type { DistressedDeal } from "./distressed";
import { stateFromAddress } from "./distressed";
import { exampleDeal } from "@/data/exampleDeal";
import { findCounty } from "@/data/florida";
import { estimatedCurrentTaxes, type FlParcel } from "./parcels";
import { usd } from "./format";

const PLACEHOLDER_RENTS = { oneBr: 1300, twoBr: 1550 };
const DEFAULT_UNITS = 24;

/** Lead facts the memo needs (sent to /api/memo and the AI). */
export interface LeadContext {
  caseNumber: string;
  caseType: string;
  lender: string;
  amountOwed: number;
  filingDate: string; // court filing date, or loan origination date for maturing loans
  maturityDate?: string;
  loanSource?: string;
  existingRatePct?: number;
  state?: string;
}

export function leadContext(d: DistressedDeal): LeadContext {
  return {
    caseNumber: d.caseNumber,
    caseType: d.caseType,
    lender: d.lender,
    amountOwed: d.amountOwed,
    filingDate: d.filingDate,
    maturityDate: d.maturityDate || undefined,
    loanSource: d.loanSource,
    existingRatePct: d.interestRate,
    state: d.state || stateFromAddress(d.address) || undefined,
  };
}

/** HUD's open data has the original loan amount only; CMBS loan tapes report the current balance. */
export const isOriginalLoanAmount = (loanSource?: string) => /hud/i.test(loanSource ?? "");

/**
 * Starting deal for a lead. Uses every real fact the lead carries (state, units, occupancy, the lender's valuation),
 * marks everything else as an estimate in `dataNotes`, and never uses the seller's old loan rate for the buyer's loan.
 */
export function dealFromLead(lead: DistressedDeal, parcel?: FlParcel | null): DealInput {
  const base = exampleDeal();
  const state = (lead.state || stateFromAddress(lead.address) || "FL").toUpperCase();
  const fl = isFlorida({ state });
  const notes: string[] = [];

  const units = lead.units > 0 ? lead.units : parcel?.units || DEFAULT_UNITS;
  if (!(lead.units > 0)) notes.push(parcel?.units ? `Unit count from the Florida property roll (${units}); the lender record has none.` : `Unit count missing from the source; ${DEFAULT_UNITS} assumed. Enter the real count.`);
  const one = Math.ceil(units / 2);

  let vacancyPct = base.vacancyPct;
  if (lead.occupancyPct && lead.occupancyPct > 0) {
    vacancyPct = Math.min(50, Math.max(3, +(100 - lead.occupancyPct).toFixed(1)));
    notes.push(`Vacancy ${vacancyPct}% from the servicer's reported occupancy of ${lead.occupancyPct.toFixed(1)}%.`);
  }

  const county = fl ? findCounty(lead.county) ?? (parcel ? findCounty(parcel.county) : undefined) : undefined;
  const tax = fl ? { ...base.tax, millage: county?.millage ?? base.tax.millage } : otherStateTax();

  const build = (price: number, rentScale = 1): DealInput => {
    const expenses = defaultExpenses(units, price, tax.millage);
    if (!fl) {
      expenses.taxes = Math.round((price * OTHER_STATE_DEFAULTS.taxRatePct) / 100);
      expenses.insurance = OTHER_STATE_DEFAULTS.insurancePerUnit * units;
    }
    return {
      ...base,
      name: lead.propertyName,
      address: lead.address,
      county: county?.key ?? (fl ? base.county : lead.county),
      state,
      yearBuilt: parcel?.yearBuilt ?? undefined,
      units,
      unitMix: [
        { type: "1BR/1BA", count: one, rent: Math.round(PLACEHOLDER_RENTS.oneBr * rentScale), sf: 700 },
        { type: "2BR/1BA", count: units - one, rent: Math.round(PLACEHOLDER_RENTS.twoBr * rentScale), sf: 925 },
      ],
      vacancyPct,
      askingPrice: price,
      purchasePrice: price,
      expenses,
      tax,
      financing: { ...base.financing }, // today's terms for the buyer, not the seller's old note rate
    };
  };

  // Price: the lender's property valuation when the source has one, with the rents that valuation implies at a
  // market cap rate (flat placeholder rents against a real valuation give meaningless returns); otherwise
  // placeholder rents, priced at that cap rate.
  const cap = base.assumptions.exitCapRatePct / 100;
  let price: number;
  let rentScale = 1;
  if (lead.estValue && lead.estValue > 0) {
    price = Math.round(lead.estValue / 1000) * 1000;
    notes.push(`Price set to the lender's most recent valuation (${usd(price)}, ${lead.loanSource || "loan file"}), not an asking price.`);
    // NOI is linear in the rent scale: solve NOI(scale) = price x cap from two points.
    const n1 = analyze(build(price, 1)).noi, n2 = analyze(build(price, 2)).noi;
    if (n2 > n1) rentScale = Math.min(10, Math.max(0.3, 1 + (price * cap - n1) / (n2 - n1)));
    const avg = Math.round(((PLACEHOLDER_RENTS.oneBr * one + PLACEHOLDER_RENTS.twoBr * (units - one)) / units) * rentScale);
    notes.push(`Rents (avg ${usd(avg)}/unit) are implied by that valuation at a ${base.assumptions.exitCapRatePct}% cap, not actual rents. Enter the rent roll.`);
  } else {
    notes.push(`Rents are placeholders (${usd(PLACEHOLDER_RENTS.oneBr)} 1BR / ${usd(PLACEHOLDER_RENTS.twoBr)} 2BR). Enter the rent roll.`);
    price = 1_000_000;
    for (let i = 0; i < 4; i++) price = Math.max(100_000, Math.round(analyze(build(price)).noi / cap / 1000) * 1000);
    notes.push(`No price in the source: estimated at a ${base.assumptions.exitCapRatePct}% cap on placeholder rents (${usd(price)}). Enter the asking price.`);
  }
  let deal = build(price, rentScale);

  if (fl && parcel) {
    const t = estimatedCurrentTaxes(parcel, deal.tax.millage);
    if (t) {
      deal = { ...deal, expenses: { ...deal.expenses, taxes: t } };
      notes.push(`Current taxes estimated from the Florida property roll (${usd(t)}/yr); year built ${parcel.yearBuilt ?? "n/a"}.`);
    }
  } else if (fl) {
    notes.push("Seller's current tax bill unknown: taxes estimated at the post-sale level.");
  } else {
    notes.push(`Taxes (${OTHER_STATE_DEFAULTS.taxRatePct}% of price) and insurance (${usd(OTHER_STATE_DEFAULTS.insurancePerUnit)}/unit) are placeholders: the app has no local rates for ${state}.`);
  }
  return { ...deal, dataNotes: notes };
}
