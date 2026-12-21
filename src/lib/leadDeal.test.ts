import { describe, expect, it } from "vitest";
import { dealFromLead, leadContext } from "./leadDeal";
import { analyze, maxOffer, stressTests } from "./underwriting";
import { templateMemo, systemPrompt } from "./memo";
import type { DistressedDeal } from "./distressed";

const lead = (o: Partial<DistressedDeal>): DistressedDeal => ({
  id: "m_x", propertyName: "Test Apartments", address: "785 Fairmount Place, Bronx, NY 10460", county: "Bronx", state: "NY",
  units: 25, caseNumber: "CMBS-1-1", caseType: "maturing-loan", filingDate: "2023-12-04", maturityDate: "2027-06-01",
  lender: "Starwood Mortgage Capital LLC", amountOwed: 7_000_000, sourceUrl: "", receivedAt: "", origin: "edgar",
  loanSource: "SEC EDGAR ABS-EE", interestRate: 3.1, ...o,
});
const memoFor = (l: DistressedDeal) => {
  const d = dealFromLead(l);
  return { d, memo: templateMemo({ deal: d, results: analyze(d), maxOffer: maxOffer(d), stress: stressTests(d), distressed: leadContext(l) }) };
};

describe("lead to deal", () => {
  it("keeps Florida rules out of a New York deal", () => {
    const { d, memo } = memoFor(lead({ estValue: 9_000_000 }));
    expect(d.state).toBe("NY");
    expect(memo).not.toMatch(/Florida|mills|wind\/flood/);
    expect(stressTests(d).map((s) => s.name)).not.toContain("FL tax reassessment");
    expect(systemPrompt("NY")).toMatch(/not Florida/);
  });

  it("prices at the lender's valuation, else from income, never at the loan amount", () => {
    expect(dealFromLead(lead({ estValue: 9_000_000 })).purchasePrice).toBe(9_000_000);
    const d = dealFromLead(lead({ estValue: 0, amountOwed: 974_100, units: 96, origin: "hud", loanSource: "HUD Insured MF" }));
    expect(d.purchasePrice).not.toBe(974_000);
    const r = analyze(d);
    expect(r.goingInCapPct).toBeGreaterThan(5);
    expect(r.goingInCapPct).toBeLessThan(8);
  });

  it("describes a maturing loan with its maturity date and no court wording", () => {
    const { memo } = memoFor(lead({ estValue: 9_000_000 }));
    expect(memo).toContain("Loan maturing 2027-06-01");
    expect(memo).toContain("originated 2023-12-04");
    expect(memo).not.toMatch(/court|filed/);
  });

  it("uses the reported occupancy, today's loan rate, and flags missing units and estimates", () => {
    const d = dealFromLead(lead({ occupancyPct: 92, units: 0, interestRate: 3.1 }));
    expect(d.vacancyPct).toBe(8);
    expect(d.financing.ratePct).toBe(6.5);
    expect(d.dataNotes!.join(" ")).toMatch(/Unit count missing/);
    expect(memoFor(lead({ units: 0 })).memo).toMatch(/Estimates, not facts about this property/);
  });

  it("uses the property roll for a Florida lead", () => {
    const l = lead({ address: "1800 Woodwinds Dr, Bradenton, FL 34208", county: "Manatee", state: "FL", units: 96, origin: "hud", loanSource: "HUD Insured MF", estValue: 0 });
    const d = dealFromLead(l, { id: "41-1", countyNo: "51", county: "Manatee", address: "1701 WOODWINDS CIR", city: "", zip: "34208", units: 96, yearBuilt: 1986, justValue: 8_000_000, lastSalePrice: null, lastSaleYear: null, ownerName: "", ownerMailingAddress: "", rollYear: "2026F" });
    expect(d.yearBuilt).toBe(1986);
    expect(d.county).toBe("manatee");
    expect(d.expenses.taxes).toBe(Math.round(8_000_000 * 14.6 / 1000));
    const memo = templateMemo({ deal: d, results: analyze(d), maxOffer: maxOffer(d), stress: stressTests(d), distressed: leadContext(l) });
    expect(memo).toContain("original loan amount");
    expect(memo).toMatch(/Florida resets assessed value/);
  });
});

describe("reported CMBS income", () => {
  const base = { estValue: 11_400_000, revenue: 891_000, noi: 593_629, operatingExpenses: 297_371, financialsEndDate: "2026-06-30", financialsBasis: "most recent, 6 months annualized", occupancyPct: 96 };
  it("matches the deal's income and expenses to the servicer's statement", () => {
    const d = dealFromLead(lead(base));
    const r = analyze(d);
    expect(Math.abs(r.egi - 891_000)).toBeLessThan(891_000 * 0.01);
    expect(Math.abs(r.opex - 297_371)).toBeLessThan(297_371 * 0.02);
    expect(Math.abs(r.noi - 593_629)).toBeLessThan(593_629 * 0.03);
    expect(d.purchasePrice).toBe(11_400_000);
    expect(d.dataNotes!.join(" ")).toMatch(/Income from the servicer's statement \(most recent, 6 months annualized, period ending 2026-06-30\)/);
    expect(d.dataNotes!.join(" ")).not.toMatch(/placeholders/);
  });
  it("does not use negative reported income", () => {
    const d = dealFromLead(lead({ ...base, noi: -332_563, revenue: 1_000_000 }));
    expect(d.dataNotes!.join(" ")).toMatch(/negative net operating income/);
    expect(analyze(d).noi).toBeGreaterThan(0);
  });
});
