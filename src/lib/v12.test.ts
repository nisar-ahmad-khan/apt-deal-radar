import { describe, it, expect, beforeAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { newGrokToken, isGrokToken, validateSearch, parseLocations, buildSetupPrompt, buildSearchPrompt, leadStatus, leadHeadline, leadMatches, dueForAlert, type SavedSearch } from "./grok";
import { matchNotifications } from "./notify";
import { canAutoAlert } from "./plans";
import { extractJson, acceptLeads, exampleLeads, runLeadSearch } from "./leadSearch";
import { validateDistressed, filterDistressed, type DistressedDeal } from "./distressed";

const search = (o: Partial<SavedSearch> = {}): SavedSearch => ({
  id: "s_abc123", userId: "ray@example.com", name: "Gulf box", locations: ["Sarasota County, FL"],
  unitsMin: 10, unitsMax: 100, priceMin: 0, priceMax: 5_000_000, yearMin: 0, yearMax: 0,
  leadKind: "both", frequency: "manual", createdAt: "2026-11-01T00:00:00Z", ...o,
});
const lead = (o: Record<string, unknown> = {}): DistressedDeal =>
  validateDistressed([{ address: "1 Main St, Sarasota, FL", county: "Sarasota", units: 24, case_number: "2026-CA-1", case_type: "pre-foreclosure", filing_date: "2026-11-02", amount_owed: 2_000_000, ...o }], "grok-bot").ok[0];

describe("grok connection + prompts", () => {
  it("tokens are random and well-formed", () => {
    const a = newGrokToken(), b = newGrokToken();
    expect(isGrokToken(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(isGrokToken("ywg_short")).toBe(false);
  });
  it("setup prompt carries webhook, ping and token, and forbids background routines", () => {
    const t = newGrokToken();
    const p = buildSetupPrompt("https://app.yieldwren.com", t);
    expect(p).toContain("https://app.yieldwren.com/api/distressed");
    expect(p).toContain("https://app.yieldwren.com/api/grok/ping");
    expect(p).toContain(`Bearer ${t}`);
    expect(p).toMatch(/Do NOT run anything in the background/);
    expect(p.toLowerCase()).not.toContain("credit");
  });
  it("search prompt: manual = run once, weekly = at most one weekly routine; includes buy box + search_id", () => {
    const t = newGrokToken();
    const m = buildSearchPrompt(search(), "https://x.test", t);
    expect(m).toContain("Do NOT create a routine");
    expect(m).toContain('"search_id":"s_abc123"');
    expect(m).toContain("Sarasota County, FL");
    expect(m).toContain("10–100 units");
    const w = buildSearchPrompt(search({ frequency: "weekly" }), "https://x.test", t);
    expect(w).toMatch(/once a week/);
    expect(w).not.toMatch(/every day/);
    expect((m + w).toLowerCase()).not.toContain("credit");
  });
});

describe("saved search validation", () => {
  it("parses locations, swaps reversed ranges, defaults to manual", () => {
    expect(parseLocations("Sarasota, Manatee;\nsarasota, Tampa")).toEqual(["Sarasota", "Manatee", "Tampa"]);
    const v = validateSearch({ locations: "Sarasota County", unitsMin: "50", unitsMax: "10", priceMax: "$3,000,000", frequency: "daily" });
    expect(v.ok).toBe(true);
    if (v.ok) {
      expect([v.value.unitsMin, v.value.unitsMax]).toEqual([10, 50]);
      expect(v.value.priceMax).toBe(3_000_000);
      expect(v.value.frequency).toBe("manual"); // "daily" is not offered
      expect(v.value.autoAlerts).toBe(false);
    }
    expect(validateSearch({ locations: "  " }).ok).toBe(false);
  });
});

describe("easy-to-read lead cards", () => {
  const today = "2026-11-16";
  it("status badge", () => {
    expect(leadStatus({ caseType: "pre-foreclosure" }, today)).toBe("Pre-foreclosure");
    expect(leadStatus({ caseType: "foreclosure", auctionDate: "2026-12-03" }, today)).toBe("Auction scheduled");
    expect(leadStatus({ caseType: "foreclosure", auctionDate: "2026-10-01" }, today)).toBe("Sold");
    expect(leadStatus({ caseType: "REO" }, today)).toBe("Sold");
  });
  it("plain-English headline", () => {
    expect(leadHeadline({ caseType: "foreclosure", auctionDate: "2026-12-03", filingDate: "", units: 24, county: "Sarasota", address: "" }, today)).toBe("Foreclosure auction Dec 3 · 24 units · Sarasota");
    expect(leadHeadline({ caseType: "pre-foreclosure", filingDate: "2026-11-02", units: 0, county: "Manatee", address: "" }, today)).toBe("Pre-foreclosure filed Nov 2 · Manatee");
  });
});

describe("buy-box matching + notifications (no LLM)", () => {
  it("matches area and buy box", () => {
    expect(leadMatches(search(), lead())).toBe(true);
    expect(leadMatches(search(), lead({ county: "Manatee", address: "9 Elm, Bradenton, FL" }))).toBe(false);
    expect(leadMatches(search(), lead({ units: 4 }))).toBe(false);
    expect(leadMatches(search(), lead({ amount_owed: 9_000_000 }))).toBe(false);
    expect(leadMatches(search({ leadKind: "foreclosure" }), lead())).toBe(false);
    expect(leadMatches(search({ locations: ["Sarasota"] }), lead({ units: 0, amount_owed: 0 }))).toBe(true); // unknowns pass
  });
  it("notifies the right users once", () => {
    const mine = { ...lead(), userId: "ray@example.com" };
    const shared = lead({ case_number: "2026-CA-2" });
    const other = search({ id: "s_other", userId: "bob@example.com" });
    const notes = matchNotifications([mine, shared], [search(), other], new Set());
    expect(notes.filter((n) => n.userId === "ray@example.com")).toHaveLength(2);
    expect(notes.filter((n) => n.userId === "bob@example.com")).toHaveLength(1); // only the shared lead
    expect(notes[0].body).toContain("Pre-foreclosure filed");
    const again = matchNotifications([mine], [search()], new Set(notes.map((n) => `${n.userId}|${n.key}`)));
    expect(again).toHaveLength(0);
  });
});

describe("auto-alerts tier gate", () => {
  it("only Pro and Team", () => {
    expect(canAutoAlert("trial")).toBe(false);
    expect(canAutoAlert("scout")).toBe(false);
    expect(canAutoAlert("pro")).toBe(true);
    expect(canAutoAlert("team")).toBe(true);
    expect(canAutoAlert(undefined)).toBe(false);
  });
  it("dueForAlert respects plan, toggle and once-a-day spacing", () => {
    const now = Date.parse("2026-11-16T12:00:00Z");
    const plans: Record<string, string> = { "pro@x.com": "pro", "scout@x.com": "scout" };
    const list = [
      search({ id: "a", userId: "pro@x.com", autoAlerts: true }),
      search({ id: "b", userId: "scout@x.com", autoAlerts: true }),
      search({ id: "c", userId: "pro@x.com", autoAlerts: false }),
      search({ id: "d", userId: "pro@x.com", autoAlerts: true, lastRunAt: "2026-11-16T06:00:00Z" }),
      search({ id: "e", userId: "pro@x.com", autoAlerts: true, lastRunAt: "2026-11-15T06:00:00Z" }),
    ];
    expect(dueForAlert(list, (u) => plans[u], canAutoAlert, now).map((s) => s.id)).toEqual(["a", "e"]);
  });
});

describe("in-app search fallback never fabricates", () => {
  it("extracts JSON and drops leads without a source link", () => {
    const recs = extractJson('Here you go:\n```json\n{"deals":[{"address":"1 A St","case_number":"X1","case_type":"foreclosure","source_url":"https://clerk.example.gov/x1"},{"address":"2 B St","case_number":"X2","case_type":"foreclosure"}]}\n```');
    expect(recs).toHaveLength(2);
    const ok = acceptLeads(recs, search(), "ai-search");
    expect(ok).toHaveLength(1);
    expect(ok[0].userId).toBe("ray@example.com");
    expect(ok[0].searchId).toBe("s_abc123");
  });
  it("example leads are clearly labeled", () => {
    const ex = exampleLeads(search());
    expect(ex.length).toBeGreaterThan(0);
    for (const l of ex) { expect(l.origin).toBe("sample"); expect(l.propertyName).toMatch(/^EXAMPLE/); expect(l.caseNumber).toMatch(/^EXAMPLE/); }
  });
  it("uses xAI Responses API + web_search when a key is set", async () => {
    process.env.LLM_API_KEY = "test-key";
    let sent: Record<string, unknown> = {};
    const fake = (async (url: string, init: RequestInit) => {
      sent = { url, ...JSON.parse(String(init.body)) };
      return new Response(JSON.stringify({ model: "grok-4.3", output: [{ type: "message", content: [{ type: "output_text", text: '{"deals":[{"address":"5 C St, Sarasota","county":"Sarasota","case_number":"2026-CA-9","case_type":"lis pendens","source_url":"https://www.sarasotaclerk.com/case/9"}]}' }] }], usage: { input_tokens: 100, output_tokens: 50 } }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await runLeadSearch(search(), fake);
    delete process.env.LLM_API_KEY;
    expect(String(sent.url)).toMatch(/\/responses$/);
    expect(sent.tools).toEqual([{ type: "web_search" }]);
    expect(r.live).toBe(true);
    expect(r.leads).toHaveLength(1);
    expect(r.leads[0].caseType).toBe("pre-foreclosure");
  });
  it("without a key returns examples and says so", async () => {
    delete process.env.LLM_API_KEY;
    const r = await runLeadSearch(search());
    expect(r.live).toBe(false);
    expect(r.notice).toMatch(/EXAMPLE/);
    expect(r.notice.toLowerCase()).not.toContain("credit");
  });
});

describe("store: per-user token, ingest → notifications, account deletion", () => {
  let getStore: typeof import("./db").getStore;
  beforeAll(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yw-"));
    process.env.DB_PATH = path.join(dir, "db.json");
    fs.writeFileSync(process.env.DB_PATH, JSON.stringify({ users: [], deals: [], comps: [], distressed: [], usage: [] }));
    ({ getStore } = await import("./db"));
  });
  it("end to end", async () => {
    const st = getStore();
    await st.ensureUser("ray@example.com", "Ray");
    const tok = await st.getGrokToken("ray@example.com");
    expect(await st.getGrokToken("ray@example.com")).toBe(tok);
    expect((await st.userByGrokToken(tok))?.id).toBe("ray@example.com");
    await st.markGrokSeen("ray@example.com");
    expect((await st.getUser("ray@example.com")).grokConnectedAt).toBeTruthy();
    await st.upsertSearch(search());
    const r = await st.ingestLeads([{ ...lead(), userId: "ray@example.com" }]);
    expect(r).toMatchObject({ added: 1, notified: 1 });
    expect(await st.ingestLeads([{ ...lead(), userId: "ray@example.com" }])).toMatchObject({ added: 0, duplicates: 1, notified: 0 });
    expect((await st.listNotifications("ray@example.com")).filter((n) => !n.read)).toHaveLength(1);
    await st.markNotificationsRead("ray@example.com");
    expect((await st.listNotifications("ray@example.com")).filter((n) => !n.read)).toHaveLength(0);
    expect(await st.listDistressed("bob@example.com")).toHaveLength(0); // private to Ray
    const rotated = await st.getGrokToken("ray@example.com", true);
    expect(await st.userByGrokToken(tok)).toBeUndefined();
    expect((await st.userByGrokToken(rotated))?.id).toBe("ray@example.com");
    await st.deleteUserData("ray@example.com");
    expect(await st.listSearches("ray@example.com")).toHaveLength(0);
    expect(await st.listDistressed("ray@example.com")).toHaveLength(0);
    expect(await st.listNotifications("ray@example.com")).toHaveLength(0);
    expect(await st.userByGrokToken(rotated)).toBeUndefined();
  });
});

describe("maturing-loan leads & filters", () => {
  it("parses maturing-loan fields and formats headline", () => {
    const res = validateDistressed([
      {
        property_name: "Palms Apartments",
        address: "100 Oak Ave, Tampa, FL 33602",
        county: "Hillsborough",
        units: 48,
        case_number: "HUD-067-11223",
        case_type: "maturing-loan",
        maturity_date: "2027-06-01",
        interest_rate: 4.15,
        amount_owed: 4200000,
        lender: "Example HUD Servicer",
      },
    ], "hud");
    expect(res.ok).toHaveLength(1);
    expect(res.ok[0].state).toBe("FL");
    expect(res.ok[0].maturityDate).toBe("2027-06-01");
    expect(res.ok[0].interestRate).toBe(4.15);
    expect(leadStatus(res.ok[0])).toBe("Maturing loan");
    expect(leadHeadline(res.ok[0])).toBe("Loan maturing Jun 1 · 48 units · Hillsborough, FL");
  });

  it("filters by state (FL vs ALL) and maturity window", () => {
    const flSoon = lead({ case_number: "L1", case_type: "maturing-loan", state: "FL", maturity_date: new Date(Date.now() + 180 * 864e5).toISOString().slice(0, 10) });
    const txLater = lead({ case_number: "L2", case_type: "maturing-loan", address: "200 Main St, Austin, TX 78701", county: "Travis", state: "TX", maturity_date: new Date(Date.now() + 540 * 864e5).toISOString().slice(0, 10) });
    const rows = [flSoon, txLater, lead({ case_number: "C1" })];
    expect(filterDistressed(rows, { state: "FL" }).map((r) => r.caseNumber)).toEqual(["L1", "C1"]);
    expect(filterDistressed(rows, { state: "ALL", maturityMonths: 12 }).map((r) => r.caseNumber)).toEqual(["L1"]);
    expect(filterDistressed(rows, { state: "ALL", maturityMonths: 24 }).map((r) => r.caseNumber)).toEqual(["L1", "L2"]);
  });
});
