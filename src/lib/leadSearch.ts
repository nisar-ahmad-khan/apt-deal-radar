/**
 * "Run search now" fallback for users without Grok Bot: one xAI API call with live web search.
 * Leads without a public source link are dropped (never fabricate). With no LLM_API_KEY we return
 * clearly-labeled EXAMPLE leads instead.
 */
import { llmConfig } from "./llm";
import { validateDistressed, type DistressedDeal } from "./distressed";
import { buyBoxLines, type SavedSearch } from "./grok";

export interface SearchRun {
  leads: DistressedDeal[];
  live: boolean;
  notice: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
}

export function searchMessages(s: SavedSearch, today = new Date().toISOString().slice(0, 10)) {
  return [
    { role: "system", content: "You research PUBLIC court and county records for real-estate investors. Use web search. Only report cases you actually found on an official or public records page, with its URL. Never invent, guess or fill in cases. Output ONLY JSON." },
    { role: "user", content: [
      `Today is ${today}. Find distressed apartment / multifamily (5+ units) properties in public records matching:`,
      ...buyBoxLines(s).map((l) => `- ${l}`),
      `Look at county Clerk of Court official records / case search and foreclosure sale calendars (e.g. <county>.realforeclose.com), last 90 days and upcoming sales.`,
      `Return JSON: {"deals":[{"property_name":"","address":"","county":"","units":0,"case_number":"","case_type":"pre-foreclosure|foreclosure","filing_date":"YYYY-MM-DD","auction_date":"YYYY-MM-DD or empty","lender":"","amount_owed":0,"est_value":0,"source_url":"https://..."}]}`,
      `If you cannot verify any matching case, return {"deals":[]}. Max 15 deals.`,
    ].join("\n") },
  ];
}

/** Pull the first JSON object/array out of model text. */
export function extractJson(text: string): Record<string, unknown>[] {
  const cleaned = text.replace(/```(?:json)?/gi, "");
  const start = cleaned.search(/[[{]/);
  if (start < 0) return [];
  for (let end = cleaned.length; end > start; end--) {
    const ch = cleaned[end - 1];
    if (ch !== "}" && ch !== "]") continue;
    try {
      const j = JSON.parse(cleaned.slice(start, end));
      const arr = Array.isArray(j) ? j : Array.isArray(j?.deals) ? j.deals : [];
      return arr.filter((x: unknown) => x && typeof x === "object");
    } catch { /* keep shrinking */ }
  }
  return [];
}

/** Keep only leads with a real http(s) source link; tag owner + search. */
export function acceptLeads(records: Record<string, unknown>[], s: SavedSearch, origin: DistressedDeal["origin"]): DistressedDeal[] {
  const withSource = records.filter((r) => /^https?:\/\/[^\s]+\.[^\s]+/i.test(String(r.source_url ?? r.sourceUrl ?? "")));
  return validateDistressed(withSource, origin).ok.map((d) => ({ ...d, userId: s.userId, searchId: s.id }));
}

/** Clearly-labeled fake leads so the screens can be tried without any keys. */
export function exampleLeads(s: SavedSearch, today = new Date()): DistressedDeal[] {
  const loc = s.locations[0] || "Sarasota County, FL";
  const county = loc.replace(/,.*$/, "").replace(/\s+county$/i, "").trim();
  const iso = (days: number) => new Date(today.getTime() + days * 864e5).toISOString().slice(0, 10);
  const units = Math.max(s.unitsMin || 12, 8);
  const recs = [
    { property_name: `EXAMPLE – ${county} Garden Apartments`, address: `100 Example Ave, ${county}, FL`, county, units, case_number: `EXAMPLE-${s.id.slice(-4)}-01`, case_type: "pre-foreclosure", filing_date: iso(-6), lender: "Example Bank (sample)", amount_owed: Math.max(s.priceMin, 1_850_000), est_value: Math.max(s.priceMin, 1_850_000) * 1.3 },
    { property_name: `EXAMPLE – ${county} Court Villas`, address: `200 Sample St, ${county}, FL`, county, units: units + 12, case_number: `EXAMPLE-${s.id.slice(-4)}-02`, case_type: "foreclosure", filing_date: iso(-120), auction_date: iso(17), lender: "Sample Lending LLC (sample)", amount_owed: Math.max(s.priceMin, 3_400_000), est_value: Math.max(s.priceMin, 3_400_000) * 1.2 },
  ].filter((r) => s.leadKind === "both" || r.case_type === s.leadKind);
  return validateDistressed(recs, "sample").ok.map((d) => ({ ...d, userId: s.userId, searchId: s.id }));
}

function outputText(j: Record<string, unknown>): string {
  if (typeof j.output_text === "string") return j.output_text;
  const out = (j.output as { type?: string; content?: { type?: string; text?: string }[] }[] | undefined) ?? [];
  const parts: string[] = [];
  for (const item of out) for (const c of item.content ?? []) if (c.type === "output_text" && c.text) parts.push(c.text);
  if (parts.length) return parts.join("\n");
  const choices = j.choices as { message?: { content?: string } }[] | undefined;
  return choices?.[0]?.message?.content ?? "";
}

export async function runLeadSearch(s: SavedSearch, fetchImpl: typeof fetch = fetch): Promise<SearchRun> {
  const { apiKey, baseUrl, model } = llmConfig();
  if (!apiKey) {
    return { leads: exampleLeads(s), live: false, model: "example", promptTokens: 0, completionTokens: 0, notice: "AI search is off (no LLM_API_KEY), so these are EXAMPLE leads — not real cases. Connect Grok Bot or add an xAI key for real court records." };
  }
  try {
    // xAI Responses API with server-side live web search tool.
    const res = await fetchImpl(`${baseUrl}/responses`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, input: searchMessages(s), tools: [{ type: "web_search" }], temperature: 0.1 }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
    const j = (await res.json()) as Record<string, unknown>;
    const records = extractJson(outputText(j));
    const leads = acceptLeads(records, s, "ai-search");
    const usage = (j.usage ?? {}) as Record<string, number>;
    const dropped = records.length - leads.length;
    return {
      leads, live: true, model: String(j.model || model),
      promptTokens: usage.input_tokens ?? usage.prompt_tokens ?? 0,
      completionTokens: usage.output_tokens ?? usage.completion_tokens ?? 0,
      notice: leads.length ? `Found ${leads.length} public record${leads.length > 1 ? "s" : ""}${dropped ? ` (${dropped} skipped: no source link)` : ""}. Always open the court link to confirm.` : "No matching public filings found this time.",
    };
  } catch (e) {
    return { leads: [], live: false, model, promptTokens: 0, completionTokens: 0, notice: `Search failed (${(e as Error).message})` };
  }
}
