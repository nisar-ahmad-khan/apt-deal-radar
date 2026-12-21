import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AccountsNotReadyError } from "./authRoute";
import type { Comp } from "./comps";
import type { DistressedDeal, DistressedFilter } from "./distressed";
import { filterDistressed, stateFromAddress } from "./distressed";
import type { SavedSearch } from "./grok";
import { newGrokToken } from "./grok";
import { matchNotifications, type AppNotification } from "./notify";
import { DEFAULT_PLAN_ID, currentPeriod } from "./plans";
import { sampleComps, sampleDistressed } from "@/data/samples";
import type { SavedDeal, Store, UsageEvent, User } from "./db";

function getClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type Row = Record<string, unknown>;

const toUser = (r: Row): User => ({
  id: String(r.id),
  email: String(r.email ?? r.id),
  name: r.name ? String(r.name) : undefined,
  planId: String(r.plan_id ?? DEFAULT_PLAN_ID),
  stripeCustomerId: r.stripe_customer_id ? String(r.stripe_customer_id) : undefined,
  onboardedAt: r.onboarded_at === undefined ? undefined : (r.onboarded_at as string | null),
  createdAt: r.created_at ? String(r.created_at) : undefined,
  lastLoginAt: r.last_login_at ? String(r.last_login_at) : undefined,
  grokToken: r.grok_token ? String(r.grok_token) : undefined,
  grokConnectedAt: r.grok_connected_at ? String(r.grok_connected_at) : undefined,
  grokLastSeenAt: r.grok_last_seen_at ? String(r.grok_last_seen_at) : undefined,
  distressedSeenAt: r.distressed_seen_at ? String(r.distressed_seen_at) : undefined,
});

const toDeal = (r: Row): SavedDeal => ({
  id: String(r.id),
  userId: String(r.user_id),
  name: String(r.name),
  status: r.status as SavedDeal["status"],
  input: r.input as SavedDeal["input"],
  summary: r.summary as SavedDeal["summary"],
  memo: r.memo ? String(r.memo) : undefined,
  createdAt: String(r.created_at),
  updatedAt: String(r.updated_at),
});

const toComp = (r: Row): Comp => ({
  id: String(r.id),
  name: String(r.name ?? ""),
  address: String(r.address ?? ""),
  city: String(r.city ?? ""),
  county: String(r.county ?? ""),
  saleDate: String(r.sale_date ?? ""),
  price: Number(r.price ?? 0),
  units: Number(r.units ?? 0),
  sf: Number(r.sf ?? 0),
  yearBuilt: Number(r.year_built ?? 0),
  noi: r.noi === null || r.noi === undefined ? NaN : Number(r.noi),
  reportedCapPct: r.reported_cap_pct === null || r.reported_cap_pct === undefined ? NaN : Number(r.reported_cap_pct),
  source: String(r.source ?? ""),
});

const toDistressed = (r: Row): DistressedDeal => ({
  id: String(r.id),
  propertyName: String(r.property_name),
  address: String(r.address),
  county: String(r.county ?? ""),
  state: r.state ? String(r.state) : undefined,
  units: Number(r.units ?? 0),
  caseNumber: String(r.case_number),
  caseType: r.case_type as DistressedDeal["caseType"],
  filingDate: String(r.filing_date ?? ""),
  auctionDate: String(r.auction_date ?? ""),
  maturityDate: String(r.maturity_date ?? ""),
  lender: String(r.lender ?? ""),
  amountOwed: Number(r.amount_owed ?? 0),
  estValue: Number(r.est_value ?? 0),
  interestRate: r.interest_rate === null || r.interest_rate === undefined ? undefined : Number(r.interest_rate),
  dscr: r.dscr === null || r.dscr === undefined ? undefined : Number(r.dscr),
  occupancyPct: r.occupancy_pct === null || r.occupancy_pct === undefined ? undefined : Number(r.occupancy_pct),
  loanSource: r.loan_source ? String(r.loan_source) : undefined,
  sourceUrl: String(r.source_url ?? ""),
  receivedAt: String(r.received_at),
  origin: r.origin as DistressedDeal["origin"],
  userId: r.user_id ? String(r.user_id) : undefined,
  searchId: r.search_id ? String(r.search_id) : undefined,
  ownerName: r.owner_name ? String(r.owner_name) : undefined,
  ownerMailingAddress: r.owner_mailing_address ? String(r.owner_mailing_address) : undefined,
  ownerParcelId: r.owner_parcel_id ? String(r.owner_parcel_id) : undefined,
  revenue: r.revenue === null || r.revenue === undefined ? undefined : Number(r.revenue),
  noi: r.noi === null || r.noi === undefined ? undefined : Number(r.noi),
  operatingExpenses: r.operating_expenses === null || r.operating_expenses === undefined ? undefined : Number(r.operating_expenses),
  financialsEndDate: r.financials_end_date ? String(r.financials_end_date) : undefined,
  financialsBasis: r.financials_basis ? String(r.financials_basis) : undefined,
});

const fromDistressed = (d: DistressedDeal) => ({
  id: d.id,
  property_name: d.propertyName,
  address: d.address,
  county: d.county || "",
  state: (d.state || stateFromAddress(d.address) || "").toUpperCase(),
  units: d.units || 0,
  case_number: d.caseNumber,
  case_type: d.caseType,
  filing_date: d.filingDate || "",
  auction_date: d.auctionDate || "",
  maturity_date: d.maturityDate || "",
  lender: d.lender || "",
  amount_owed: d.amountOwed || 0,
  est_value: d.estValue || 0,
  interest_rate: d.interestRate ?? null,
  dscr: d.dscr ?? null,
  occupancy_pct: d.occupancyPct ?? null,
  loan_source: d.loanSource ?? null,
  source_url: d.sourceUrl || "",
  received_at: d.receivedAt,
  origin: d.origin,
  user_id: d.userId || "",
  search_id: d.searchId ?? null,
});

const toSearch = (r: Row): SavedSearch => ({
  id: String(r.id),
  userId: String(r.user_id),
  name: String(r.name),
  locations: Array.isArray(r.locations) ? (r.locations as string[]) : [],
  unitsMin: Number(r.units_min ?? 0),
  unitsMax: Number(r.units_max ?? 0),
  priceMin: Number(r.price_min ?? 0),
  priceMax: Number(r.price_max ?? 0),
  yearMin: Number(r.year_min ?? 0),
  yearMax: Number(r.year_max ?? 0),
  leadKind: (r.lead_kind as SavedSearch["leadKind"]) ?? "both",
  frequency: (r.frequency as SavedSearch["frequency"]) ?? "manual",
  createdAt: String(r.created_at),
  lastRunAt: r.last_run_at ? String(r.last_run_at) : undefined,
  lastRunNote: r.last_run_note ? String(r.last_run_note) : undefined,
  autoAlerts: !!r.auto_alerts,
});

const toNote = (r: Row): AppNotification => ({
  id: String(r.id),
  userId: String(r.user_id),
  key: String(r.key),
  title: String(r.title),
  body: String(r.body),
  leadId: String(r.lead_id),
  searchId: String(r.search_id),
  read: !!r.read,
  createdAt: String(r.created_at),
});

const toUsage = (r: Row): UsageEvent => ({
  id: String(r.id),
  userId: String(r.user_id),
  kind: r.kind as UsageEvent["kind"],
  model: String(r.model),
  promptTokens: Number(r.prompt_tokens ?? 0),
  completionTokens: Number(r.completion_tokens ?? 0),
  totalTokens: Number(r.total_tokens ?? 0),
  costUsd: Number(r.cost_usd ?? 0),
  live: !!r.live,
  period: String(r.period),
  createdAt: String(r.created_at),
});

function check<T>(res: { data: T | null; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(`Supabase error: ${res.error.message}`);
  if (res.data === null) throw new Error("Supabase error: unexpected empty result");
  return res.data as NonNullable<T>;
}
function checkRows(res: { data: Row[] | null; error: { message: string } | null }): Row[] {
  if (res.error) throw new Error(`Supabase error: ${res.error.message}`);
  return res.data ?? [];
}
function checkMaybe(res: { data: Row | null; error: { message: string } | null }): Row | null {
  if (res.error) throw new Error(`Supabase error: ${res.error.message}`);
  return res.data;
}
function checkVoid(res: { error: { message: string } | null }): void {
  if (res.error) throw new Error(`Supabase error: ${res.error.message}`);
}

export class SupabaseStore implements Store {
  private sb = getClient();
  private seeded = false;

  private async ensureSeeded() {
    if (this.seeded) return;
    this.seeded = true;
    try {
      const { count } = await this.sb.from("distressed").select("id", { count: "exact", head: true });
      if (count === 0) {
        const samples = sampleDistressed();
        if (samples.length) await this.addDistressed(samples);
      }
      const { count: compCount } = await this.sb.from("comps").select("id", { count: "exact", head: true });
      if (compCount === 0) {
        const comps = sampleComps();
        if (comps.length) await this.addComps(comps);
      }
    } catch {
      this.seeded = false;
    }
  }

  async getUser(id: string): Promise<User> {
    const data = checkMaybe(await this.sb.from("users").select("*").eq("id", id).maybeSingle());
    return data ? toUser(data) : { id, email: `${id}@local`, planId: DEFAULT_PLAN_ID };
  }

  async getPasswordHash(email: string) {
    const res = await this.sb.from("users").select("id, password_hash").eq("id", email).maybeSingle();
    if (res.error?.message.includes("password_hash")) throw new AccountsNotReadyError();
    const r = checkMaybe(res);
    return { exists: !!r, hash: r?.password_hash ? String(r.password_hash) : undefined };
  }

  async registerUser(email: string, name: string, passwordHash: string): Promise<User> {
    await this.ensureUser(email, name);
    return toUser(check(await this.sb.from("users").update({ password_hash: passwordHash }).eq("id", email).select("*").single()));
  }

  async ensureUser(email: string, name: string): Promise<User> {
    const now = new Date().toISOString();
    const existing = checkMaybe(await this.sb.from("users").select("*").eq("id", email).maybeSingle());
    if (!existing) {
      const row = { id: email, email, name, plan_id: DEFAULT_PLAN_ID, onboarded_at: null, created_at: now, last_login_at: now };
      return toUser(check(await this.sb.from("users").insert(row).select("*").single()));
    }
    const updated = check(await this.sb.from("users").update({ name: name || existing.name, last_login_at: now }).eq("id", email).select("*").single());
    return toUser(updated);
  }

  async setOnboarded(userId: string, done: boolean): Promise<void> {
    checkVoid(await this.sb.from("users").update({ onboarded_at: done ? new Date().toISOString() : null }).eq("id", userId));
  }

  async setPlan(userId: string, planId: string): Promise<void> {
    const existing = checkMaybe(await this.sb.from("users").select("id").eq("id", userId).maybeSingle());
    if (existing) checkVoid(await this.sb.from("users").update({ plan_id: planId }).eq("id", userId));
    else checkVoid(await this.sb.from("users").insert({ id: userId, email: `${userId}@local`, plan_id: planId }));
  }

  async listDeals(userId: string): Promise<SavedDeal[]> {
    const rows = checkRows(await this.sb.from("deals").select("*").eq("user_id", userId).order("updated_at", { ascending: false }));
    return rows.map(toDeal);
  }

  async getDeal(userId: string, id: string): Promise<SavedDeal | undefined> {
    const row = checkMaybe(await this.sb.from("deals").select("*").eq("user_id", userId).eq("id", id).maybeSingle());
    return row ? toDeal(row) : undefined;
  }

  async upsertDeal(d: SavedDeal): Promise<SavedDeal> {
    const row = { id: d.id, user_id: d.userId, name: d.name, status: d.status, input: d.input, summary: d.summary, memo: d.memo ?? null, created_at: d.createdAt, updated_at: d.updatedAt };
    return toDeal(check(await this.sb.from("deals").upsert(row, { onConflict: "id" }).select("*").single()));
  }

  async deleteDeal(userId: string, id: string): Promise<void> {
    checkVoid(await this.sb.from("deals").delete().eq("user_id", userId).eq("id", id));
  }

  async listComps(): Promise<Comp[]> {
    await this.ensureSeeded();
    return checkRows(await this.sb.from("comps").select("*")).map(toComp);
  }

  async addComps(c: Comp[]): Promise<void> {
    if (!c.length) return;
    const rows = c.map((x) => ({
      id: x.id, name: x.name, address: x.address, city: x.city, county: x.county, sale_date: x.saleDate,
      price: x.price, units: Math.round(x.units || 0), sf: x.sf || 0, year_built: Math.round(x.yearBuilt || 0),
      noi: Number.isFinite(x.noi) ? x.noi : null, reported_cap_pct: Number.isFinite(x.reportedCapPct) ? x.reportedCapPct : null, source: x.source,
    }));
    checkVoid(await this.sb.from("comps").upsert(rows, { onConflict: "id" }));
  }

  async clearComps(): Promise<void> {
    checkVoid(await this.sb.from("comps").delete().neq("id", ""));
  }

  async listDistressed(userId?: string, filter?: DistressedFilter): Promise<DistressedDeal[]> {
    await this.ensureSeeded();
    let q = this.sb.from("distressed").select("*");
    if (userId) q = q.or(`user_id.eq.,user_id.eq.${userId}`);
    if (filter?.state && filter.state !== "ALL") q = q.eq("state", filter.state.toUpperCase());
    if (filter?.caseType && filter.caseType !== "all") {
      if (filter.caseType === "distressed") q = q.in("case_type", ["pre-foreclosure", "foreclosure", "REO"]);
      else q = q.eq("case_type", filter.caseType);
    }
    const rows = checkRows(await q.order("received_at", { ascending: false }).limit(500)).map(toDistressed);
    return filterDistressed(rows, filter);
  }

  async getGrokToken(userId: string, rotate = false): Promise<string> {
    const existing = checkMaybe(await this.sb.from("users").select("*").eq("id", userId).maybeSingle());
    if (!existing) {
      const tok = newGrokToken();
      checkVoid(await this.sb.from("users").insert({ id: userId, email: userId, plan_id: DEFAULT_PLAN_ID, grok_token: tok }));
      return tok;
    }
    if (!existing.grok_token || rotate) {
      const tok = newGrokToken();
      const patch = rotate ? { grok_token: tok, grok_connected_at: null, grok_last_seen_at: null } : { grok_token: tok };
      checkVoid(await this.sb.from("users").update(patch).eq("id", userId));
      return tok;
    }
    return String(existing.grok_token);
  }

  async userByGrokToken(token: string): Promise<User | undefined> {
    if (!token) return undefined;
    const row = checkMaybe(await this.sb.from("users").select("*").eq("grok_token", token).maybeSingle());
    return row ? toUser(row) : undefined;
  }

  async markGrokSeen(userId: string): Promise<void> {
    const u = checkMaybe(await this.sb.from("users").select("grok_connected_at").eq("id", userId).maybeSingle());
    if (!u) return;
    const now = new Date().toISOString();
    checkVoid(await this.sb.from("users").update({ grok_last_seen_at: now, grok_connected_at: u.grok_connected_at || now }).eq("id", userId));
  }

  async listSearches(userId: string): Promise<SavedSearch[]> {
    return checkRows(await this.sb.from("searches").select("*").eq("user_id", userId).order("created_at", { ascending: false })).map(toSearch);
  }

  async listAllSearches(): Promise<SavedSearch[]> {
    return checkRows(await this.sb.from("searches").select("*")).map(toSearch);
  }

  async getSearch(userId: string, id: string): Promise<SavedSearch | undefined> {
    const row = checkMaybe(await this.sb.from("searches").select("*").eq("user_id", userId).eq("id", id).maybeSingle());
    return row ? toSearch(row) : undefined;
  }

  async upsertSearch(s: SavedSearch): Promise<SavedSearch> {
    const row = {
      id: s.id, user_id: s.userId, name: s.name, locations: s.locations,
      units_min: s.unitsMin, units_max: s.unitsMax, price_min: s.priceMin, price_max: s.priceMax,
      year_min: s.yearMin, year_max: s.yearMax, lead_kind: s.leadKind, frequency: s.frequency,
      created_at: s.createdAt, last_run_at: s.lastRunAt ?? null, last_run_note: s.lastRunNote ?? null, auto_alerts: !!s.autoAlerts,
    };
    return toSearch(check(await this.sb.from("searches").upsert(row, { onConflict: "id" }).select("*").single()));
  }

  async deleteSearch(userId: string, id: string): Promise<void> {
    checkVoid(await this.sb.from("searches").delete().eq("user_id", userId).eq("id", id));
  }

  async addDistressed(d: DistressedDeal[]): Promise<{ added: number; duplicates: number }> {
    if (!d.length) return { added: 0, duplicates: 0 };
    let added = 0, duplicates = 0;
    for (const x of d) {
      const countyLower = (x.county || "").toLowerCase();
      const uid = x.userId || "";
      const existing = checkMaybe(await this.sb.from("distressed").select("id").eq("case_number", x.caseNumber).eq("county_key", countyLower).eq("user_id", uid).maybeSingle());
      const row = fromDistressed(x);
      if (existing) {
        row.id = String(existing.id);
        checkVoid(await this.sb.from("distressed").update(row).eq("id", row.id));
        duplicates++;
      } else {
        checkVoid(await this.sb.from("distressed").insert(row));
        added++;
      }
    }
    return { added, duplicates };
  }

  async ingestLeads(d: DistressedDeal[]): Promise<{ added: number; duplicates: number; notified: number }> {
    const r = await this.addDistressed(d);
    if (!d.length) return { ...r, notified: 0 };
    const [searches, notesRows] = await Promise.all([
      this.listAllSearches(),
      checkRows(await this.sb.from("notifications").select("user_id,key")),
    ]);
    const existing = new Set(notesRows.map((x) => `${x.user_id}|${x.key}`));
    const stored: DistressedDeal[] = [];
    for (const x of d) {
      const row = checkMaybe(await this.sb.from("distressed").select("*").eq("case_number", x.caseNumber).eq("county_key", (x.county || "").toLowerCase()).eq("user_id", x.userId || "").maybeSingle());
      stored.push(row ? toDistressed(row) : x);
    }
    const notes = matchNotifications(stored, searches, existing);
    if (notes.length) {
      const rows = notes.map((n) => ({
        id: n.id, user_id: n.userId, key: n.key, title: n.title, body: n.body,
        lead_id: n.leadId, search_id: n.searchId, read: n.read, created_at: n.createdAt,
      }));
      checkVoid(await this.sb.from("notifications").upsert(rows, { onConflict: "user_id,key", ignoreDuplicates: true }));
    }
    return { ...r, notified: notes.length };
  }

  async listNotifications(userId: string): Promise<AppNotification[]> {
    return checkRows(await this.sb.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(50)).map(toNote);
  }

  async markNotificationsRead(userId: string): Promise<void> {
    checkVoid(await this.sb.from("notifications").update({ read: true }).eq("user_id", userId));
  }

  async markDistressedSeen(userId: string): Promise<string | undefined> {
    const u = checkMaybe(await this.sb.from("users").select("distressed_seen_at").eq("id", userId).maybeSingle());
    const prev = u?.distressed_seen_at ? String(u.distressed_seen_at) : undefined;
    if (u) checkVoid(await this.sb.from("users").update({ distressed_seen_at: new Date().toISOString() }).eq("id", userId));
    return prev;
  }

  async deleteDistressed(id: string, userId?: string): Promise<void> {
    let q = this.sb.from("distressed").delete().eq("id", id);
    if (userId) q = q.or(`user_id.eq.,user_id.eq.${userId}`);
    checkVoid(await q);
  }

  async deleteUserData(userId: string): Promise<void> {
    await Promise.all([
      this.sb.from("notifications").delete().eq("user_id", userId),
      this.sb.from("deals").delete().eq("user_id", userId),
      this.sb.from("searches").delete().eq("user_id", userId),
      this.sb.from("distressed").delete().eq("user_id", userId),
      this.sb.from("usage").delete().eq("user_id", userId),
      this.sb.from("users").delete().eq("id", userId),
    ]);
  }

  async addUsage(u: UsageEvent): Promise<void> {
    const row = {
      id: u.id, user_id: u.userId, kind: u.kind, model: u.model,
      prompt_tokens: u.promptTokens, completion_tokens: u.completionTokens, total_tokens: u.totalTokens,
      cost_usd: u.costUsd, live: u.live, period: u.period, created_at: u.createdAt,
    };
    checkVoid(await this.sb.from("usage").insert(row));
  }

  async usageForPeriod(userId: string, period = currentPeriod()): Promise<UsageEvent[]> {
    return checkRows(await this.sb.from("usage").select("*").eq("user_id", userId).eq("period", period)).map(toUsage);
  }
}
