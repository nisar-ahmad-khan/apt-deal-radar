import { describe, it, expect } from "vitest";
import {
  analyze, irr, npv, monthlyPayment, principalFromPayment, loanBalance, maxOffer, stressTests,
  floridaReassessedTaxes, liftRealization, sizeLoan, DealInput,
} from "./underwriting";
import { exampleDeal } from "@/data/exampleDeal";

const close = (a: number, b: number, tol = 0.01) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe("finance helpers", () => {
  it("monthly payment matches standard amortization", () => {
    // $1,000,000 @ 6% / 30y = $5,995.51
    close(monthlyPayment(1_000_000, 6, 30), 5995.51, 0.01);
  });
  it("interest-only when amort = 0", () => {
    close(monthlyPayment(1_200_000, 6, 0), 6000, 1e-6);
  });
  it("zero-rate loan divides evenly", () => {
    close(monthlyPayment(360_000, 0, 30), 1000, 1e-6);
  });
  it("principalFromPayment inverts monthlyPayment", () => {
    const p = monthlyPayment(2_500_000, 7.1, 25);
    close(principalFromPayment(p, 7.1, 25), 2_500_000, 0.01);
  });
  it("loan balance after 5 years", () => {
    // $1M @ 6% 30y, balance after 60 pmts ≈ $930,543.57
    close(loanBalance(1_000_000, 6, 30, 60), 930_543.57, 0.01);
    expect(loanBalance(1_000_000, 6, 0, 60)).toBe(1_000_000);
  });
  it("IRR of simple cash flows", () => {
    close(irr([-100, 110]), 10, 1e-4);
    close(irr([-1000, 100, 100, 100, 1100]), 10, 1e-4);
    expect(Number.isNaN(irr([100, 100]))).toBe(true);
    close(npv(irr([-500, 200, 200, 200]), [-500, 200, 200, 200]), 0, 1e-4);
  });
  it("Florida reassessment uses ratio × millage", () => {
    close(floridaReassessedTaxes(3_600_000, { millage: 13.2, assessmentRatioPct: 85 }), 40_392, 0.5);
  });
  it("lift realization ramps linearly", () => {
    close(liftRealization(1, 12, true), 6.5 / 12, 1e-9); // avg of 1/12..12/12
    expect(liftRealization(2, 12, true)).toBe(1);
    expect(liftRealization(1, 0, true)).toBe(1);
    expect(liftRealization(3, 12, false)).toBe(0);
  });
  it("loan sizing picks the tightest constraint", () => {
    const f = { downPct: 25, ratePct: 7, amortYears: 30, termYears: 10, maxLtvPct: 80, dscrTarget: 1.25, loanFeesPct: 1 };
    const rich = sizeLoan(1_000_000, 200_000, f);
    expect(rich.constraint).toBe("down payment");
    close(rich.loanAmount, 750_000, 0.01);
    const thin = sizeLoan(1_000_000, 50_000, f);
    expect(thin.constraint).toBe("DSCR");
    close(thin.annualDebtService * 1.25, 50_000, 0.01);
  });
});

describe("analyze()", () => {
  const deal = exampleDeal();
  const r = analyze(deal);

  it("computes income and NOI from the rent roll", () => {
    // GPR = (12*1325 + 12*1575) * 12 = 417,600
    close(r.gpr, 417_600, 0.01);
    const egi = 417_600 * 0.93 + 40 * 24 * 12;
    close(r.egi, egi, 0.01);
    close(r.noi, r.egi - r.opex, 1e-6);
    close(r.goingInCapPct, (r.noi / 3_600_000) * 100, 1e-9);
  });
  it("management fee is % of EGI", () => {
    close(r.opexBreakdown["Management"], r.egi * 0.06, 0.01);
  });
  it("debt metrics are consistent", () => {
    close(r.dscr, r.noi / r.loan.annualDebtService, 1e-9);
    close(r.debtYieldPct, (r.noi / r.loan.loanAmount) * 100, 1e-9);
    expect(r.dscr).toBeGreaterThanOrEqual(1.25 - 1e-9);
    close(r.cashOnCashPct, (r.proForma[0].cashFlow / r.equityRequired) * 100, 1e-6);
  });
  it("equity = price - loan + closing + fees + reno", () => {
    close(r.equityRequired, 3_600_000 - r.loan.loanAmount + 72_000 + r.loan.loanAmount * 0.01 + 8000 * 24, 0.01);
  });
  it("stabilized NOI includes the rent lift", () => {
    expect(r.stabilizedNoi).toBeGreaterThan(r.noi);
    // lift = 125*24*12 = 36,000 GPR → net of vacancy and mgmt
    close(r.stabilizedNoi - r.noi, 36_000 * 0.93 * (1 - 0.06), 0.01);
  });
  it("5-year pro forma with refi and sale", () => {
    expect(r.proForma).toHaveLength(5);
    expect(r.proForma[1].noi).toBeGreaterThan(r.proForma[0].noi);
    expect(r.cashFlows).toHaveLength(6);
    expect(r.refi?.year).toBe(3);
    close(r.refi!.cashOut, r.refi!.newLoan - r.refi!.payoff - r.refi!.costs, 1e-6);
    close(r.sale.netProceeds, r.sale.salePrice - r.sale.sellingCosts - r.sale.loanPayoff, 1e-6);
    // IRR solves NPV=0
    close(npv(r.irrPct, r.cashFlows), 0, 0.01);
    close(r.equityMultiple, r.cashFlows.slice(1).reduce((a, b) => a + b, 0) / r.equityRequired, 1e-9);
  });
  it("no value-add => stabilized == in-place and no refi when disabled", () => {
    const d: DealInput = { ...deal, valueAdd: { ...deal.valueAdd, renoPerUnit: 0, rentLiftPerUnit: 0, refiYear: 0 } };
    const x = analyze(d);
    close(x.stabilizedNoi, x.noi, 1e-6);
    expect(x.refi).toBeNull();
  });
});

describe("maxOffer()", () => {
  it("returns a price that meets the IRR target and one just above that misses", () => {
    const deal = exampleDeal();
    const m = maxOffer(deal);
    expect(m.price).toBeGreaterThan(0);
    expect(m.irrPct).toBeGreaterThanOrEqual(deal.targets.targetIrrPct - 1e-6);
    const taxesAt = (p: number) => floridaReassessedTaxes(p, deal.tax);
    const above = analyze({ ...deal, purchasePrice: m.price + 10_000, expenses: { ...deal.expenses, taxes: taxesAt(m.price + 10_000) } });
    expect(above.irrPct).toBeLessThan(deal.targets.targetIrrPct);
  });
  it("lower target => higher max offer", () => {
    const deal = exampleDeal();
    const a = maxOffer({ ...deal, targets: { targetIrrPct: 18, targetCocPct: 0 } });
    const b = maxOffer({ ...deal, targets: { targetIrrPct: 10, targetCocPct: 0 } });
    expect(b.price).toBeGreaterThan(a.price);
  });
});

describe("stressTests()", () => {
  const deal = exampleDeal();
  const s = stressTests(deal);
  const by = (n: string) => s.find((x) => x.name === n)!;
  it("has all scenarios", () => {
    expect(s.map((x) => x.name)).toEqual(["Base case", "Rents -10%", "Rate +1%", "Insurance +30%", "FL tax reassessment", "All combined"]);
  });
  it("each shock hurts", () => {
    const base = by("Base case");
    expect(by("Rents -10%").noi).toBeLessThan(base.noi);
    expect(by("Rate +1%").noi).toBeCloseTo(base.noi, 6);
    expect(by("Rate +1%").dscr).toBeLessThan(base.dscr);
    close(by("Insurance +30%").deltaNoi, -deal.expenses.insurance * 0.3, 0.01);
    expect(by("FL tax reassessment").noi).toBeLessThan(base.noi);
    expect(by("All combined").irrPct).toBeLessThan(base.irrPct);
  });
});
