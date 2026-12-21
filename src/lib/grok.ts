/**
 * Grok Bot connection + saved distressed searches.
 * We never drive Grok Bot programmatically: the user pastes a prompt we generate into THEIR Grok Bot,
 * and their bot posts leads back to a personal webhook (POST /api/distressed with their token).
 */
import { GROK_BOT_LINKS } from "@/config/links";

export type LeadKind = "pre-foreclosure" | "foreclosure" | "maturing-loan" | "both" | "all";
/** "manual" = only when the user taps Refresh (default, no background credit use). */
export type Frequency = "manual" | "weekly";

export interface SavedSearch {
  id: string;
  userId: string;
  name: string;
  locations: string[]; // counties or cities, e.g. "Sarasota County, FL"
  unitsMin: number;
  unitsMax: number; // 0 = no max
  priceMin: number;
  priceMax: number; // 0 = no max
  yearMin: number; // 0 = any
  yearMax: number; // 0 = any
  leadKind: LeadKind;
  frequency: Frequency;
  createdAt: string;
  lastRunAt?: string;
  lastRunNote?: string;
  autoAlerts?: boolean; // Pro/Team: server checks daily + notifies on new matching filings
}

export const TOKEN_PREFIX = "ywg_";

export function newGrokToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return TOKEN_PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
export const isGrokToken = (t: string) => /^ywg_[0-9a-f]{48}$/.test(t);

const clampInt = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(String(v ?? "").replace(/[$,\s]/g, "")));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0;
};

/** Split "Sarasota, Manatee; Tampa\nOrlando" into a clean list (max 10). */
export function parseLocations(v: unknown): string[] {
  const arr = Array.isArray(v) ? v.map(String) : String(v ?? "").split(/[,;\n]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr) {
    const s = raw.replace(/\s+/g, " ").trim().slice(0, 80);
    if (s && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(s); }
  }
  return out.slice(0, 10);
}

export function validateSearch(body: Record<string, unknown>): { ok: true; value: Omit<SavedSearch, "id" | "userId" | "createdAt"> } | { ok: false; error: string } {
  const locations = parseLocations(body.locations);
  if (!locations.length) return { ok: false, error: "Add at least one county or city." };
  const leadKind = (["pre-foreclosure", "foreclosure", "maturing-loan", "both", "all"] as const).find((k) => k === body.leadKind) ?? "both";
  const frequency: Frequency = body.frequency === "weekly" ? "weekly" : "manual";
  let unitsMin = clampInt(body.unitsMin, 0, 10000), unitsMax = clampInt(body.unitsMax, 0, 10000);
  let priceMin = clampInt(body.priceMin, 0, 2e9), priceMax = clampInt(body.priceMax, 0, 2e9);
  let yearMin = clampInt(body.yearMin, 0, 2100), yearMax = clampInt(body.yearMax, 0, 2100);
  if (unitsMax && unitsMin > unitsMax) [unitsMin, unitsMax] = [unitsMax, unitsMin];
  if (priceMax && priceMin > priceMax) [priceMin, priceMax] = [priceMax, priceMin];
  if (yearMax && yearMin > yearMax) [yearMin, yearMax] = [yearMax, yearMin];
  const name = String(body.name ?? "").trim().slice(0, 60) || `${locations[0]}${locations.length > 1 ? ` +${locations.length - 1}` : ""}`;
  const autoAlerts = body.autoAlerts === true || body.autoAlerts === "true";
  return { ok: true, value: { name, locations, unitsMin, unitsMax, priceMin, priceMax, yearMin, yearMax, leadKind, frequency, autoAlerts } };
}

const money = (n: number) => `$${n.toLocaleString("en-US")}`;
const range = (lo: number, hi: number, f: (n: number) => string, unit = "") =>
  lo && hi ? `${f(lo)}–${f(hi)}${unit}` : lo ? `${f(lo)}+${unit}` : hi ? `up to ${f(hi)}${unit}` : "any";

export function buyBoxLines(s: Pick<SavedSearch, "locations" | "unitsMin" | "unitsMax" | "priceMin" | "priceMax" | "yearMin" | "yearMax" | "leadKind">): string[] {
  return [
    `Locations: ${s.locations.join("; ")}`,
    `Property type: apartment / multifamily, ${range(s.unitsMin, s.unitsMax, String, " units")}`,
    `Price / amount owed: ${range(s.priceMin, s.priceMax, money)}`,
    `Year built: ${range(s.yearMin, s.yearMax, String)}`,
    `Lead types: ${s.leadKind === "all" ? "pre-foreclosures, foreclosures AND maturing mortgages" : s.leadKind === "both" ? "pre-foreclosures (lis pendens) AND foreclosures (final judgments / scheduled sales)" : s.leadKind === "maturing-loan" ? "maturing multifamily mortgages (upcoming balloon/maturity dates)" : s.leadKind === "pre-foreclosure" ? "pre-foreclosures only (lis pendens filings)" : "foreclosures only (final judgments / scheduled foreclosure sales)"}`,
  ];
}

export const LEAD_JSON_EXAMPLE = `{"deals":[{"property_name":"Palm Court Apartments","address":"123 Main St, Sarasota, FL 34236","county":"Sarasota","units":24,"case_number":"2026-CA-001234","case_type":"pre-foreclosure","filing_date":"2026-11-02","auction_date":"","lender":"First Bank","amount_owed":2150000,"source_url":"https://...clerk docket link...","search_id":"SEARCH_ID"}]}`;

function postInstructions(webhookUrl: string, token: string) {
  return [
    `HOW TO SEND RESULTS (HTTPS POST, JSON):`,
    `URL: ${webhookUrl}`,
    `Header: Authorization: Bearer ${token}`,
    `Header: Content-Type: application/json`,
    `Body format (one object per lead):`,
    LEAD_JSON_EXAMPLE,
    `Rules: case_type is "pre-foreclosure" (lis pendens) or "foreclosure" (final judgment / sale scheduled). Dates are YYYY-MM-DD. auction_date = scheduled sale date if any. amount_owed = judgment or claim amount in dollars (0 if unknown). source_url must link to the public court/clerk record you read. Only send records you actually found in public records — never invent or guess a lead. If nothing matches, send {"deals":[]} to the ping URL below instead.`,
  ];
}

/** One-time message the user pastes into their Grok Bot to connect it. */
export function buildSetupPrompt(baseUrl: string, token: string): string {
  const webhook = `${baseUrl}/api/distressed`;
  const ping = `${baseUrl}/api/grok/ping`;
  return [
    `Hi! Please connect yourself to my YieldWren account so you can send me distressed apartment leads.`,
    ``,
    `STEP 1 — Test the connection now: send an HTTPS POST to ${ping} with header "Authorization: Bearer ${token}" and body {"status":"connected"}. Tell me if it returned ok.`,
    ``,
    `STEP 2 — Remember these details (save them to memory) for every YieldWren search I send you later:`,
    ...postInstructions(webhook, token),
    `Ping URL (use when a run finds nothing): ${ping}`,
    ``,
    `STEP 3 — Only when I send a "YieldWren search" message, search the county clerk / court records (official public sites only) for matching pre-foreclosure (lis pendens) and foreclosure (final judgment, foreclosure sale) cases, then POST what you find to the URL above. Do NOT run anything in the background or create recurring routines unless a search message explicitly says WEEKLY — I'll ask when I want fresh results.`,
    ``,
    `Keep this token private. It only lets you add leads to my YieldWren account.`,
  ].join("\n");
}

/** Per-search prompt: what the "Send to Grok Bot" button copies/shares. */
export function buildSearchPrompt(s: SavedSearch, baseUrl: string, token: string): string {
  const freq = s.frequency === "weekly"
    ? "Run it once now. I chose WEEKLY: create ONE routine that repeats this search once a week (Monday 7 AM my time) — never more often."
    : "Run it ONE time, now. Do NOT create a routine or schedule — I will ask again when I want fresh results.";
  return [
    `YieldWren search "${s.name}" (search_id: ${s.id})`,
    ``,
    `Find distressed apartment buildings in public court records that match my buy box:`,
    ...buyBoxLines(s).map((l) => `- ${l}`),
    ``,
    `Where to look: each county's official Clerk of Court / court records search (for Florida counties, the Clerk's online official records and court case search, plus the county's foreclosure sale site such as <county>.realforeclose.com). Look at filings from the last 90 days for lis pendens, and upcoming / recent foreclosure sales. Use the county property appraiser to check unit count, year built and value. Skip single-family homes and condos unless they are a whole building of 5+ units.`,
    ``,
    freq,
    ``,
    ...postInstructions(`${baseUrl}/api/distressed`, token).map((l) => l.replace("SEARCH_ID", s.id)),
    `Ping URL (use when a run finds nothing): ${baseUrl}/api/grok/ping`,
    `Include "search_id":"${s.id}" on every lead.`,
  ].join("\n");
}

export const grokLinks = GROK_BOT_LINKS;

/** Best public base URL for the webhook: APP_URL env, else the request's forwarded host. */
export function publicBaseUrl(headers: Headers): string {
  const env = process.env.APP_URL?.replace(/\/$/, "");
  if (env) return env;
  const host = headers.get("x-forwarded-host") || headers.get("host") || "localhost:3210";
  const proto = headers.get("x-forwarded-proto") || (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto.split(",")[0]}://${host.split(",")[0]}`;
}

/** Does a lead fit the buy box? Unknown values (0) pass. */
export function leadMatches(s: SavedSearch, l: { units: number; amountOwed: number; caseType: string; county: string; address: string; state?: string }): boolean {
  if (s.leadKind === "both") {
    if (l.caseType !== "pre-foreclosure" && l.caseType !== "foreclosure") return false;
  } else if (s.leadKind !== "all" && l.caseType !== s.leadKind) return false;
  if (l.units && s.unitsMin && l.units < s.unitsMin) return false;
  if (l.units && s.unitsMax && l.units > s.unitsMax) return false;
  if (l.amountOwed && s.priceMax && l.amountOwed > s.priceMax) return false;
  if (l.amountOwed && s.priceMin && l.amountOwed < s.priceMin) return false;
  const hay = `${l.county} ${l.address} ${l.state ?? ""}`.toLowerCase();
  return s.locations.some((loc) => {
    const norm = loc.toLowerCase().trim();
    if (["all", "all us", "us", "usa", "nationwide"].includes(norm)) return true;
    return norm.replace(/\b(county|fl|florida)\b|,/g, " ").trim().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  });
}

export type LeadStatus = "Pre-foreclosure" | "Auction scheduled" | "Sold" | "Foreclosure" | "Maturing loan";

/** Big status badge for a lead. `today` is YYYY-MM-DD. */
export function leadStatus(l: { caseType: string; auctionDate?: string }, today = new Date().toISOString().slice(0, 10)): LeadStatus {
  if (l.caseType === "maturing-loan") return "Maturing loan";
  if (l.caseType === "REO") return "Sold";
  if (l.caseType === "pre-foreclosure") return "Pre-foreclosure";
  if (l.auctionDate) return l.auctionDate >= today ? "Auction scheduled" : "Sold";
  return "Foreclosure";
}

const shortDate = (iso: string) => {
  const d = new Date(iso + "T12:00:00");
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** Plain-English one-liner, e.g. "Foreclosure auction Dec 3 · 24 units · Sarasota". */
export function leadHeadline(l: { caseType: string; auctionDate?: string; maturityDate?: string; filingDate: string; units: number; county: string; state?: string; address: string }, today?: string): string {
  const st = leadStatus(l, today);
  const todayIso = today ?? new Date().toISOString().slice(0, 10);
  const what = st === "Maturing loan"
    ? (l.maturityDate && l.maturityDate < todayIso ? `Loan matured ${shortDate(l.maturityDate)}` : `Loan maturing${l.maturityDate ? ` ${shortDate(l.maturityDate)}` : ""}`)
    : st === "Auction scheduled" ? `Foreclosure auction ${shortDate(l.auctionDate!)}`
    : st === "Sold" ? `Sold at foreclosure${l.auctionDate ? ` ${shortDate(l.auctionDate)}` : ""}`
    : st === "Pre-foreclosure" ? `Pre-foreclosure filed${l.filingDate ? ` ${shortDate(l.filingDate)}` : ""}`
    : `Foreclosure case${l.filingDate ? ` filed ${shortDate(l.filingDate)}` : ""}`;
  const place = l.county || l.address.split(",").slice(-2, -1)[0]?.trim() || "";
  const fullPlace = place && l.state && !place.toUpperCase().includes(l.state.toUpperCase()) ? `${place}, ${l.state}` : place || l.state || "";
  return [what, l.units ? `${l.units} units` : "", fullPlace].filter(Boolean).join(" · ");
}

/** Searches due for an automatic alert check: enabled, plan allows, not checked in the last `minHours`. */
export function dueForAlert(searches: SavedSearch[], planOf: (userId: string) => string, allowed: (planId: string) => boolean, now = Date.now(), minHours = 20): SavedSearch[] {
  return searches.filter((s) => s.autoAlerts && allowed(planOf(s.userId)) && (!s.lastRunAt || now - new Date(s.lastRunAt).getTime() >= minHours * 3600e3));
}
