import { parseCsvObjects, num, pick } from "./csv";

export type CaseType = "pre-foreclosure" | "foreclosure" | "REO" | "maturing-loan";

/** Wren court-docket & maturing-mortgage feed schema (one record). */
export interface DistressedDeal {
  id: string;
  propertyName: string;
  address: string;
  county: string;
  state?: string; // 2-letter US state code, e.g. "FL"
  units: number;
  caseNumber: string;
  caseType: CaseType;
  filingDate: string; // ISO date (origination or filing date)
  lender: string;
  amountOwed: number;
  sourceUrl: string;
  receivedAt: string;
  origin: "webhook" | "upload" | "sample" | "grok-bot" | "ai-search" | "edgar" | "hud" | "freddie" | "fannie";
  estValue?: number; // appraiser just/market value if known
  auctionDate?: string; // ISO date of scheduled foreclosure sale
  maturityDate?: string; // ISO date of loan maturity
  interestRate?: number; // % e.g. 4.35
  dscr?: number;
  occupancyPct?: number;
  loanSource?: string; // e.g. "SEC EDGAR ABS-EE", "HUD Active MF"
  userId?: string; // owner; legacy/shared leads have none
  searchId?: string; // saved search that produced it
  ownerName?: string; // owner of record (Florida property roll), filled by the owners bot
  ownerMailingAddress?: string;
  ownerParcelId?: string; // fl_parcels id the owners bot matched (address or same-complex rule)
  // Property income reported by the loan servicer (CMBS loan files), annual USD.
  revenue?: number;
  noi?: number;
  operatingExpenses?: number;
  financialsEndDate?: string;
  financialsBasis?: string; // "most recent", "most recent, 6 months annualized", "underwritten at securitization"
}

export function normalizeCaseType(v: string): CaseType | null {
  const s = v.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (["pre-foreclosure", "preforeclosure", "lis-pendens", "pre"].includes(s)) return "pre-foreclosure";
  if (["foreclosure", "foreclosed", "judgment", "final-judgment", "auction"].includes(s)) return "foreclosure";
  if (["reo", "bank-owned", "real-estate-owned"].includes(s)) return "REO";
  if (["maturing-loan", "maturing", "maturity", "loan-maturing", "balloon"].includes(s)) return "maturing-loan";
  return null;
}

/** Infer 2-letter US state from an address like "123 Main St, Sarasota, FL 34236". */
export function stateFromAddress(address: string): string {
  const m = address.match(/\b([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/) || address.match(/,\s*([A-Z]{2})\b/);
  return m ? m[1] : "";
}

export interface ValidationResult {
  ok: DistressedDeal[];
  errors: { index: number; error: string }[];
}

let n = 0;
const newId = () => `d_${Date.now().toString(36)}_${(n++).toString(36)}`;

/** Accepts camelCase or snake_case keys (JSON) or CSV headers. */
export function validateDistressed(records: Record<string, unknown>[], origin: DistressedDeal["origin"]): ValidationResult {
  const ok: DistressedDeal[] = [];
  const errors: ValidationResult["errors"] = [];
  records.forEach((raw, index) => {
    const o: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) o[k.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().replace(/[^a-z0-9]+/g, "_")] = v === null || v === undefined ? "" : String(v);
    const address = pick(o, "address", "property_address");
    const caseNumber = pick(o, "case_number", "case_no", "case", "loan_id", "instrument_number");
    const caseType = normalizeCaseType(pick(o, "case_type", "type", "status"));
    if (!address) return errors.push({ index, error: "address is required" });
    if (!caseNumber) return errors.push({ index, error: "case_number is required" });
    if (!caseType) return errors.push({ index, error: "case_type must be pre-foreclosure, foreclosure, REO, or maturing-loan" });
    const filing = pick(o, "filing_date", "filed", "date", "origination_date");
    const d = filing ? new Date(filing) : null;
    const auction = pick(o, "auction_date", "sale_date");
    const a = auction ? new Date(auction) : null;
    const maturity = pick(o, "maturity_date", "maturity");
    const m = maturity ? new Date(maturity) : null;
    const searchId = pick(o, "search_id");
    const state = (pick(o, "state").toUpperCase().slice(0, 2) || stateFromAddress(address));
    const rate = num(pick(o, "interest_rate", "rate"));
    const dscr = num(pick(o, "dscr"));
    const occ = num(pick(o, "occupancy_pct", "occupancy"));
    const loanSource = pick(o, "loan_source");
    ok.push({
      id: newId(),
      propertyName: pick(o, "property_name", "name") || address,
      address,
      county: pick(o, "county"),
      ...(state ? { state } : {}),
      units: num(pick(o, "units")) || 0,
      caseNumber,
      caseType,
      filingDate: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "",
      lender: pick(o, "lender", "plaintiff", "servicer"),
      amountOwed: num(pick(o, "amount_owed", "amount", "judgment_amount", "loan_balance", "upb")) || 0,
      sourceUrl: pick(o, "source_url", "url", "docket_url"),
      receivedAt: new Date().toISOString(),
      origin,
      auctionDate: a && !isNaN(a.getTime()) ? a.toISOString().slice(0, 10) : "",
      maturityDate: m && !isNaN(m.getTime()) ? m.toISOString().slice(0, 10) : "",
      ...(Number.isFinite(rate) && rate > 0 ? { interestRate: rate } : {}),
      ...(Number.isFinite(dscr) && dscr > 0 ? { dscr } : {}),
      ...(Number.isFinite(occ) && occ > 0 ? { occupancyPct: occ } : {}),
      ...(loanSource ? { loanSource } : {}),
      estValue: num(pick(o, "est_value", "estimated_value", "market_value", "just_value", "assessed_value")) || 0,
      ...(searchId ? { searchId } : {}),
    });
  });
  return { ok, errors };
}

export function parseDistressedFeed(text: string, origin: DistressedDeal["origin"] = "upload"): ValidationResult {
  const t = text.trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    const j = JSON.parse(t);
    const arr = Array.isArray(j) ? j : Array.isArray(j.deals) ? j.deals : [j];
    return validateDistressed(arr, origin);
  }
  return validateDistressed(parseCsvObjects(t), origin);
}

/** Constant-time compare for the webhook secret. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export interface DistressedFilter {
  state?: string; // "FL", "TX", ... or "ALL"
  maturityMonths?: number; // 12, 18, 24 (filters maturing-loan records within window)
  caseType?: string; // "maturing-loan" | "distressed" | "all"
}

export function filterDistressed(rows: DistressedDeal[], filter?: DistressedFilter): DistressedDeal[] {
  if (!filter) return rows;
  const wantState = filter.state && filter.state !== "ALL" ? filter.state.toUpperCase() : "";
  const months = filter.maturityMonths && filter.maturityMonths > 0 ? filter.maturityMonths : 0;
  const now = new Date();
  const minIso = new Date(now.getTime() - 30 * 864e5).toISOString().slice(0, 10);
  const maxDate = new Date(now);
  if (months) maxDate.setMonth(maxDate.getMonth() + months);
  const maxIso = maxDate.toISOString().slice(0, 10);

  return rows.filter((d) => {
    if (wantState) {
      const st = (d.state || stateFromAddress(d.address) || "").toUpperCase();
      if (st !== wantState) return false;
    }
    if (filter.caseType && filter.caseType !== "all") {
      if (filter.caseType === "distressed" && !["pre-foreclosure", "foreclosure", "REO"].includes(d.caseType)) return false;
      if (filter.caseType === "maturing-loan" && d.caseType !== "maturing-loan") return false;
    }
    if (months) {
      if (d.caseType !== "maturing-loan" || !d.maturityDate) return false;
      if (d.maturityDate < minIso || d.maturityDate > maxIso) return false;
    }
    return true;
  });
}
