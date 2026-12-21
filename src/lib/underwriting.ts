/**
 * Pure underwriting math. No I/O, no React — safe to unit test and to run on
 * client or server. All rates are expressed as PERCENT numbers (6.5 = 6.5%).
 */

export interface UnitType {
  type: string;
  count: number;
  rent: number; // current monthly rent per unit
  sf: number; // avg square feet per unit
}

export interface Expenses {
  taxes: number; // annual $ (seller's current bill)
  insurance: number; // annual $
  utilities: number; // annual $
  repairsMaintenance: number; // annual $
  payroll: number; // annual $
  otherExpenses: number; // annual $ (admin, marketing, pest, landscaping...)
  reservesPerUnit: number; // annual $/unit
  mgmtPct: number; // % of EGI
}

export interface Financing {
  downPct: number; // % of price as down payment
  ratePct: number; // note rate
  amortYears: number; // 0 = interest only
  termYears: number;
  maxLtvPct: number;
  dscrTarget: number; // lender min DSCR used for loan sizing
  loanFeesPct: number; // % of loan
}

export interface ValueAdd {
  renoPerUnit: number; // $ per unit, funded with equity at close
  rentLiftPerUnit: number; // $/month premium once renovated
  renoMonths: number; // months to finish renovations (linear ramp)
  refiYear: number; // 0 = no refi; otherwise refi at end of this year
  refiLtvPct: number;
  refiRatePct: number;
  refiCapRatePct: number; // cap rate used to value property at refi
  refiCostsPct: number; // % of new loan
}

export interface Assumptions {
  rentGrowthPct: number;
  expenseGrowthPct: number;
  exitCapRatePct: number;
  sellingCostsPct: number;
  holdYears: number;
  closingCostsPct: number; // buyer closing costs, % of price
}

export interface Targets {
  targetIrrPct: number;
  targetCocPct: number; // 0 disables
}

export interface TaxInfo {
  millage: number; // total mills (per $1,000 of taxable value)
  assessmentRatioPct: number; // % of sale price the appraiser is expected to assess (FL ~85%)
}

export interface DealInput {
  name: string;
  address: string;
  county: string;
  state?: string; // 2-letter state; missing = Florida (the app's home market)
  dataNotes?: string[]; // which inputs are estimates or placeholders (shown in the memo)
  yearBuilt?: number;
  units: number;
  unitMix: UnitType[];
  askingPrice: number;
  purchasePrice: number;
  otherIncomeMonthlyPerUnit: number;
  vacancyPct: number;
  expenses: Expenses;
  financing: Financing;
  valueAdd: ValueAdd;
  assumptions: Assumptions;
  targets: Targets;
  tax: TaxInfo;
}

export interface LoanSizing {
  loanAmount: number;
  byDownPayment: number;
  byLtv: number;
  byDscr: number;
  constraint: "down payment" | "LTV" | "DSCR";
  monthlyPayment: number;
  annualDebtService: number;
}

export interface ProFormaYear {
  year: number;
  gpr: number;
  vacancyLoss: number;
  otherIncome: number;
  egi: number;
  opex: number;
  taxes: number;
  noi: number;
  debtService: number;
  cashFlow: number;
  dscr: number;
  loanBalanceEnd: number;
}

export interface Results {
  gpr: number;
  egi: number;
  opex: number;
  opexBreakdown: Record<string, number>;
  noi: number;
  stabilizedNoi: number;
  goingInCapPct: number;
  stabilizedCapPct: number; // stabilized NOI / purchase price
  yieldOnCostPct: number; // stabilized NOI / (price + reno + closing)
  pricePerUnit: number;
  pricePerSf: number;
  totalSf: number;
  grm: number;
  expenseRatioPct: number;
  breakevenOccupancyPct: number;
  loan: LoanSizing;
  equityRequired: number;
  renoBudget: number;
  closingCosts: number;
  loanFees: number;
  cashOnCashPct: number;
  dscr: number;
  debtYieldPct: number;
  proForma: ProFormaYear[];
  refi: null | {
    year: number;
    value: number;
    newLoan: number;
    payoff: number;
    costs: number;
    cashOut: number;
    newAnnualDebtService: number;
  };
  sale: {
    year: number;
    salePrice: number;
    sellingCosts: number;
    loanPayoff: number;
    netProceeds: number;
  };
  cashFlows: number[]; // t0..tN to equity
  irrPct: number;
  equityMultiple: number;
  reassessedTaxes: number;
}

// ---------- finance helpers ----------

export function monthlyPayment(principal: number, annualRatePct: number, amortYears: number): number {
  if (principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (amortYears <= 0) return principal * r; // interest only
  const n = amortYears * 12;
  if (r === 0) return principal / n;
  return (principal * r) / (1 - Math.pow(1 + r, -n));
}

/** Max principal supported by a monthly payment. */
export function principalFromPayment(payment: number, annualRatePct: number, amortYears: number): number {
  if (payment <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (amortYears <= 0) return r === 0 ? Infinity : payment / r;
  const n = amortYears * 12;
  if (r === 0) return payment * n;
  return (payment * (1 - Math.pow(1 + r, -n))) / r;
}

export function loanBalance(principal: number, annualRatePct: number, amortYears: number, monthsPaid: number): number {
  if (principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  if (amortYears <= 0) return principal;
  const pmt = monthlyPayment(principal, annualRatePct, amortYears);
  if (r === 0) return Math.max(0, principal - pmt * monthsPaid);
  const bal = principal * Math.pow(1 + r, monthsPaid) - (pmt * (Math.pow(1 + r, monthsPaid) - 1)) / r;
  return Math.max(0, bal);
}

export function npv(ratePct: number, cashFlows: number[]): number {
  const r = ratePct / 100;
  return cashFlows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + r, t), 0);
}

/** IRR in percent. Returns NaN if no sign change. Bisection = robust. */
export function irr(cashFlows: number[]): number {
  const hasNeg = cashFlows.some((c) => c < 0);
  const hasPos = cashFlows.some((c) => c > 0);
  if (!hasNeg || !hasPos) return NaN;
  let lo = -99.9;
  let hi = 1000;
  let fLo = npv(lo, cashFlows);
  const fHi = npv(hi, cashFlows);
  if (fLo * fHi > 0) return NaN;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid, cashFlows);
    if (Math.abs(fMid) < 1e-7) return mid;
    if (fLo * fMid < 0) hi = mid;
    else {
      lo = mid;
      fLo = fMid;
    }
  }
  return (lo + hi) / 2;
}

/** Florida rules (tax reset on sale, wind/flood insurance) apply unless the deal says it is in another state. */
export function isFlorida(d: Pick<DealInput, "state">): boolean {
  return !d.state || d.state.toUpperCase() === "FL";
}

/**
 * Outside Florida the app has no county millage: taxes are a flat placeholder share of price and insurance a
 * placeholder per unit, both shown as estimates for the user to replace.
 */
export const OTHER_STATE_DEFAULTS = { taxRatePct: 1.2, insurancePerUnit: 1000 };
export const otherStateTax = (): TaxInfo => ({ millage: OTHER_STATE_DEFAULTS.taxRatePct * 10, assessmentRatioPct: 100 });

export function floridaReassessedTaxes(price: number, tax: TaxInfo): number {
  return (price * (tax.assessmentRatioPct / 100) * tax.millage) / 1000;
}

// ---------- core ----------

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function unitCount(input: DealInput): number {
  const mixCount = sum(input.unitMix.map((u) => u.count));
  return mixCount > 0 ? mixCount : input.units;
}

/** Monthly rent roll at current rents. */
export function monthlyRentRoll(input: DealInput): number {
  return sum(input.unitMix.map((u) => u.count * u.rent));
}

function operatingYear(
  input: DealInput,
  year: number,
  liftRealization: number,
  taxesOverride?: number,
): { gpr: number; vacancyLoss: number; otherIncome: number; egi: number; opex: number; taxes: number; noi: number; breakdown: Record<string, number> } {
  const units = unitCount(input);
  const a = input.assumptions;
  const rg = Math.pow(1 + a.rentGrowthPct / 100, year - 1);
  const eg = Math.pow(1 + a.expenseGrowthPct / 100, year - 1);
  const baseMonthly = monthlyRentRoll(input);
  const liftMonthly = input.valueAdd.rentLiftPerUnit * units * liftRealization;
  const gpr = (baseMonthly + liftMonthly) * 12 * rg;
  const vacancyLoss = gpr * (input.vacancyPct / 100);
  const otherIncome = input.otherIncomeMonthlyPerUnit * units * 12 * rg;
  const egi = gpr - vacancyLoss + otherIncome;
  const e = input.expenses;
  const taxes = (taxesOverride ?? e.taxes) * eg;
  const breakdown: Record<string, number> = {
    Taxes: taxes,
    Insurance: e.insurance * eg,
    Utilities: e.utilities * eg,
    "Repairs & maintenance": e.repairsMaintenance * eg,
    Payroll: e.payroll * eg,
    Other: e.otherExpenses * eg,
    Reserves: e.reservesPerUnit * units * eg,
    Management: egi * (e.mgmtPct / 100),
  };
  const opex = sum(Object.values(breakdown));
  return { gpr, vacancyLoss, otherIncome, egi, opex, taxes, noi: egi - opex, breakdown };
}

/** Average share of rent lift realized during a given year with a linear renovation ramp. */
export function liftRealization(year: number, renoMonths: number, hasValueAdd: boolean): number {
  if (!hasValueAdd) return 0;
  if (renoMonths <= 0) return 1;
  let total = 0;
  for (let m = (year - 1) * 12 + 1; m <= year * 12; m++) total += Math.min(1, m / renoMonths);
  return total / 12;
}

export function sizeLoan(price: number, noi: number, f: Financing): LoanSizing {
  const byDownPayment = price * (1 - f.downPct / 100);
  const byLtv = price * (f.maxLtvPct / 100);
  const maxPmt = noi > 0 && f.dscrTarget > 0 ? noi / f.dscrTarget / 12 : 0;
  const byDscr = f.dscrTarget > 0 ? principalFromPayment(maxPmt, f.ratePct, f.amortYears) : Infinity;
  const loanAmount = Math.max(0, Math.min(byDownPayment, byLtv, byDscr));
  const constraint: LoanSizing["constraint"] =
    loanAmount === byDscr && byDscr < Math.min(byDownPayment, byLtv) ? "DSCR" : loanAmount === byLtv && byLtv < byDownPayment ? "LTV" : "down payment";
  const pmt = monthlyPayment(loanAmount, f.ratePct, f.amortYears);
  return { loanAmount, byDownPayment, byLtv, byDscr, constraint, monthlyPayment: pmt, annualDebtService: pmt * 12 };
}

export function analyze(input: DealInput, opts: { fixedLoanAmount?: number } = {}): Results {
  const units = unitCount(input);
  const price = input.purchasePrice;
  const va = input.valueAdd;
  const a = input.assumptions;
  const f = input.financing;
  const hasVA = va.rentLiftPerUnit > 0;
  const hold = Math.max(1, Math.round(a.holdYears));

  const yr1Current = operatingYear(input, 1, 0); // in-place, no lift
  const stab = operatingYear(input, 1, hasVA ? 1 : 0); // stabilized, today's dollars
  const totalSf = sum(input.unitMix.map((u) => u.count * u.sf));

  let loan = sizeLoan(price, yr1Current.noi, f);
  if (opts.fixedLoanAmount !== undefined) {
    const pmt = monthlyPayment(opts.fixedLoanAmount, f.ratePct, f.amortYears);
    loan = { ...loan, loanAmount: opts.fixedLoanAmount, monthlyPayment: pmt, annualDebtService: pmt * 12 };
  }
  const renoBudget = va.renoPerUnit * units;
  const closingCosts = price * (a.closingCostsPct / 100);
  const loanFees = loan.loanAmount * (f.loanFeesPct / 100);
  const equityRequired = price - loan.loanAmount + closingCosts + loanFees + renoBudget;

  // Pro forma (hold + 1 years so we can price the exit on forward NOI)
  const years: ProFormaYear[] = [];
  let curPrincipal = loan.loanAmount;
  let curRate = f.ratePct;
  let curAmort = f.amortYears;
  let monthsOnLoan = 0;
  let curDs = loan.annualDebtService;
  let refi: Results["refi"] = null;
  const cashFlows: number[] = [-equityRequired];

  const ops: ReturnType<typeof operatingYear>[] = [];
  for (let y = 1; y <= hold + 1; y++) ops.push(operatingYear(input, y, liftRealization(y, va.renoMonths, hasVA)));

  for (let y = 1; y <= hold; y++) {
    const op = ops[y - 1];
    monthsOnLoan += 12;
    const bal = loanBalance(curPrincipal, curRate, curAmort, monthsOnLoan);
    let cf = op.noi - curDs;
    years.push({
      year: y,
      gpr: op.gpr,
      vacancyLoss: op.vacancyLoss,
      otherIncome: op.otherIncome,
      egi: op.egi,
      opex: op.opex,
      taxes: op.taxes,
      noi: op.noi,
      debtService: curDs,
      cashFlow: cf,
      dscr: curDs > 0 ? op.noi / curDs : Infinity,
      loanBalanceEnd: bal,
    });
    if (va.refiYear > 0 && y === va.refiYear && y < hold) {
      const fwdNoi = ops[y].noi;
      const value = fwdNoi / (va.refiCapRatePct / 100);
      const refiSizing = sizeLoan(value, fwdNoi, {
        ...f,
        downPct: 100 - va.refiLtvPct,
        maxLtvPct: va.refiLtvPct,
        ratePct: va.refiRatePct,
      });
      const newLoan = refiSizing.loanAmount;
      const costs = newLoan * (va.refiCostsPct / 100);
      const cashOut = newLoan - bal - costs;
      if (newLoan > bal) {
        refi = { year: y, value, newLoan, payoff: bal, costs, cashOut, newAnnualDebtService: refiSizing.annualDebtService };
        cf += cashOut;
        curPrincipal = newLoan;
        curRate = va.refiRatePct;
        curAmort = f.amortYears;
        monthsOnLoan = 0;
        curDs = refiSizing.annualDebtService;
        years[years.length - 1].loanBalanceEnd = newLoan;
      }
    }
    cashFlows.push(cf);
  }

  const exitNoi = ops[hold].noi;
  const salePrice = exitNoi / (a.exitCapRatePct / 100);
  const sellingCosts = salePrice * (a.sellingCostsPct / 100);
  const loanPayoff = years[years.length - 1].loanBalanceEnd;
  const netProceeds = salePrice - sellingCosts - loanPayoff;
  cashFlows[cashFlows.length - 1] += netProceeds;

  const distributions = sum(cashFlows.slice(1));
  const yr1 = years[0];

  return {
    gpr: yr1Current.gpr,
    egi: yr1Current.egi,
    opex: yr1Current.opex,
    opexBreakdown: yr1Current.breakdown,
    noi: yr1Current.noi,
    stabilizedNoi: stab.noi,
    goingInCapPct: (yr1Current.noi / price) * 100,
    stabilizedCapPct: (stab.noi / price) * 100,
    yieldOnCostPct: (stab.noi / (price + renoBudget + closingCosts)) * 100,
    pricePerUnit: price / units,
    pricePerSf: totalSf > 0 ? price / totalSf : 0,
    totalSf,
    grm: price / yr1Current.gpr,
    expenseRatioPct: (yr1Current.opex / yr1Current.egi) * 100,
    breakevenOccupancyPct: ((yr1Current.opex + loan.annualDebtService) / (yr1Current.gpr + yr1Current.otherIncome)) * 100,
    loan,
    equityRequired,
    renoBudget,
    closingCosts,
    loanFees,
    cashOnCashPct: (yr1.cashFlow / equityRequired) * 100,
    dscr: loan.annualDebtService > 0 ? yr1Current.noi / loan.annualDebtService : Infinity,
    debtYieldPct: loan.loanAmount > 0 ? (yr1Current.noi / loan.loanAmount) * 100 : Infinity,
    proForma: years,
    refi,
    sale: { year: hold, salePrice, sellingCosts, loanPayoff, netProceeds },
    cashFlows,
    irrPct: irr(cashFlows),
    equityMultiple: distributions / equityRequired,
    reassessedTaxes: floridaReassessedTaxes(price, input.tax),
  };
}

// ---------- max offer ----------

export interface MaxOffer {
  price: number;
  pricePerUnit: number;
  irrPct: number;
  cocPct: number;
  dscr: number;
  bindingTarget: string;
  vsAskingPct: number;
}

/**
 * Highest purchase price that still meets target IRR, target CoC (if > 0) and
 * lender DSCR. Taxes are re-assessed at each candidate price (Florida resets
 * assessed value on sale) so the answer is not flattered by the seller's bill.
 */
export function maxOffer(input: DealInput, opts: { reassessTaxes?: boolean } = {}): MaxOffer {
  const reassess = opts.reassessTaxes ?? true;
  const evalAt = (price: number) => {
    const d: DealInput = {
      ...input,
      purchasePrice: price,
      expenses: { ...input.expenses, taxes: reassess ? floridaReassessedTaxes(price, input.tax) : input.expenses.taxes },
    };
    return analyze(d);
  };
  const meets = (r: Results) =>
    (Number.isFinite(r.irrPct) && r.irrPct >= input.targets.targetIrrPct) &&
    (input.targets.targetCocPct <= 0 || r.cashOnCashPct >= input.targets.targetCocPct) &&
    (r.dscr >= input.financing.dscrTarget - 1e-9);

  let lo = Math.max(1, input.askingPrice * 0.05);
  let hi = input.askingPrice * 3;
  if (!meets(evalAt(lo))) {
    const r = evalAt(lo);
    return { price: 0, pricePerUnit: 0, irrPct: r.irrPct, cocPct: r.cashOnCashPct, dscr: r.dscr, bindingTarget: "No price meets targets", vsAskingPct: -100 };
  }
  if (meets(evalAt(hi))) lo = hi;
  else {
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (meets(evalAt(mid))) lo = mid;
      else hi = mid;
      if (hi - lo < 100) break;
    }
  }
  const price = Math.floor(lo / 1000) * 1000;
  const r = evalAt(price);
  // which target binds just above?
  const above = evalAt(price + 5000);
  let binding = "none (capped at 3x asking)";
  if (!(Number.isFinite(above.irrPct) && above.irrPct >= input.targets.targetIrrPct)) binding = `IRR ${input.targets.targetIrrPct}%`;
  else if (input.targets.targetCocPct > 0 && above.cashOnCashPct < input.targets.targetCocPct) binding = `Cash-on-cash ${input.targets.targetCocPct}%`;
  else if (above.dscr < input.financing.dscrTarget) binding = `DSCR ${input.financing.dscrTarget}x`;
  return {
    price,
    pricePerUnit: price / unitCount(input),
    irrPct: r.irrPct,
    cocPct: r.cashOnCashPct,
    dscr: r.dscr,
    bindingTarget: binding,
    vsAskingPct: (price / input.askingPrice - 1) * 100,
  };
}

// ---------- stress tests ----------

export interface StressResult {
  name: string;
  description: string;
  noi: number;
  capPct: number;
  dscr: number;
  cocPct: number;
  irrPct: number;
  deltaNoi: number;
}

export function stressTests(input: DealInput): StressResult[] {
  const base = analyze(input);
  const reassessed = floridaReassessedTaxes(input.purchasePrice, input.tax);
  const scenarios: { name: string; description: string; mutate: (d: DealInput) => DealInput }[] = [
    { name: "Base case", description: "As underwritten", mutate: (d) => d },
    {
      name: "Rents -10%",
      description: "All in-place rents cut 10%",
      mutate: (d) => ({ ...d, unitMix: d.unitMix.map((u) => ({ ...u, rent: u.rent * 0.9 })) }),
    },
    {
      name: "Rate +1%",
      description: `Note rate ${input.financing.ratePct}% → ${input.financing.ratePct + 1}% (refi rate too)`,
      mutate: (d) => ({ ...d, financing: { ...d.financing, ratePct: d.financing.ratePct + 1 }, valueAdd: { ...d.valueAdd, refiRatePct: d.valueAdd.refiRatePct + 1 } }),
    },
    {
      name: "Insurance +30%",
      description: isFlorida(input) ? "Florida wind/flood premium shock" : "Insurance premium shock",
      mutate: (d) => ({ ...d, expenses: { ...d.expenses, insurance: d.expenses.insurance * 1.3 } }),
    },
    ...(!isFlorida(input) ? [] : [{
      name: "FL tax reassessment",
      description: `Taxes reset to ${input.tax.assessmentRatioPct}% of price × ${input.tax.millage} mills = $${Math.round(reassessed).toLocaleString("en-US")}`,
      mutate: (d: DealInput) => ({ ...d, expenses: { ...d.expenses, taxes: reassessed } }),
    }]),
    {
      name: "All combined",
      description: "Every shock above at once",
      mutate: (d) => ({
        ...d,
        unitMix: d.unitMix.map((u) => ({ ...u, rent: u.rent * 0.9 })),
        financing: { ...d.financing, ratePct: d.financing.ratePct + 1 },
        valueAdd: { ...d.valueAdd, refiRatePct: d.valueAdd.refiRatePct + 1 },
        expenses: { ...d.expenses, insurance: d.expenses.insurance * 1.3, taxes: isFlorida(input) ? reassessed : d.expenses.taxes },
      }),
    },
  ];
  return scenarios.map((s) => {
    const d = s.mutate(input);
    // For stress, hold the base loan amount fixed (lender already sized it); only payment changes.
    const r = analyzeWithFixedLoan(d, base.loan.loanAmount);
    return {
      name: s.name,
      description: s.description,
      noi: r.noi,
      capPct: r.goingInCapPct,
      dscr: r.dscr,
      cocPct: r.cashOnCashPct,
      irrPct: r.irrPct,
      deltaNoi: r.noi - base.noi,
    };
  });
}

/** Analyze but force the original loan amount (so a stress shows DSCR erosion instead of a smaller loan). */
export function analyzeWithFixedLoan(input: DealInput, loanAmount: number): Results {
  return analyze(input, { fixedLoanAmount: loanAmount });
}

// ---------- defaults ----------

/** Florida-flavored default assumptions. All editable in the UI. */
export const FLORIDA_DEFAULTS = {
  vacancyPct: 7,
  otherIncomeMonthlyPerUnit: 40,
  perUnit: {
    insurance: 1900, // FL coastal garden 2025-26 renewals commonly $1.5k–$2.5k/unit
    utilities: 1100, // water/sewer/trash/common electric
    repairsMaintenance: 950,
    payroll: 1200,
    otherExpenses: 650,
    reserves: 300,
  },
  mgmtPct: 6,
  financing: { downPct: 30, ratePct: 6.5, amortYears: 30, termYears: 10, maxLtvPct: 75, dscrTarget: 1.25, loanFeesPct: 1 },
  valueAdd: { renoPerUnit: 8000, rentLiftPerUnit: 125, renoMonths: 12, refiYear: 3, refiLtvPct: 70, refiRatePct: 6.25, refiCapRatePct: 6.25, refiCostsPct: 1 },
  assumptions: { rentGrowthPct: 3, expenseGrowthPct: 3.5, exitCapRatePct: 6.5, sellingCostsPct: 2, holdYears: 5, closingCostsPct: 2 },
  targets: { targetIrrPct: 14, targetCocPct: 0 },
  assessmentRatioPct: 85,
};

export function defaultExpenses(units: number, price: number, millage: number): Expenses {
  const p = FLORIDA_DEFAULTS.perUnit;
  return {
    taxes: Math.round(floridaReassessedTaxes(price, { millage, assessmentRatioPct: FLORIDA_DEFAULTS.assessmentRatioPct })),
    insurance: p.insurance * units,
    utilities: p.utilities * units,
    repairsMaintenance: p.repairsMaintenance * units,
    payroll: p.payroll * units,
    otherExpenses: p.otherExpenses * units,
    reservesPerUnit: p.reserves,
    mgmtPct: FLORIDA_DEFAULTS.mgmtPct,
  };
}
