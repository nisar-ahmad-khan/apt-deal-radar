import { DealInput, defaultExpenses, FLORIDA_DEFAULTS } from "@/lib/underwriting";

/** Realistic example: 24-unit 1985 garden complex in Sarasota, asking $3.6M. */
export function exampleDeal(): DealInput {
  const units = 24;
  const price = 3_600_000;
  const exp = defaultExpenses(units, price, 13.2);
  return {
    name: "Palm Hollow Apartments (example)",
    address: "4120 Example Palm Ln, Sarasota, FL 34232",
    county: "sarasota",
    yearBuilt: 1985,
    units,
    unitMix: [
      { type: "1BR/1BA", count: 12, rent: 1325, sf: 700 },
      { type: "2BR/1BA", count: 12, rent: 1575, sf: 925 },
    ],
    askingPrice: price,
    purchasePrice: price,
    otherIncomeMonthlyPerUnit: FLORIDA_DEFAULTS.otherIncomeMonthlyPerUnit,
    vacancyPct: FLORIDA_DEFAULTS.vacancyPct,
    expenses: { ...exp, taxes: 31_500 }, // seller's current (pre-sale) tax bill
    financing: { ...FLORIDA_DEFAULTS.financing },
    valueAdd: { ...FLORIDA_DEFAULTS.valueAdd },
    assumptions: { ...FLORIDA_DEFAULTS.assumptions },
    targets: { ...FLORIDA_DEFAULTS.targets },
    tax: { millage: 13.2, assessmentRatioPct: FLORIDA_DEFAULTS.assessmentRatioPct },
  };
}

export function blankDeal(): DealInput {
  const d = exampleDeal();
  return { ...d, name: "", address: "" };
}
