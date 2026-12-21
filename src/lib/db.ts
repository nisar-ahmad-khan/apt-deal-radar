/**
 * v1 persistence: a single local JSON file (data/db.json).
 * Every access goes through the `Store` interface so a Supabase/Postgres
 * implementation can drop in later (see README "Moving to Supabase").
 * Single-process only — fine for local/demo; on Vercel the filesystem is
 * ephemeral, so set up Supabase before real users.
 */
import fs from "fs";
import path from "path";
import type { DealInput } from "./underwriting";
import type { Comp } from "./comps";
import { filterDistressed, type DistressedDeal, type DistressedFilter } from "./distressed";
import { newGrokToken, type SavedSearch } from "./grok";
import { matchNotifications, type AppNotification } from "./notify";
import { DEFAULT_PLAN_ID, currentPeriod } from "./plans";
import { sampleComps, sampleDistressed } from "@/data/samples";
import { SupabaseStore } from "./supabaseStore";

export type { DistressedFilter };

export interface SavedDeal {
  id: string;
  userId: string;
  name: string;
  status: "lead" | "underwriting" | "offer" | "under-contract" | "passed" | "closed";
  input: DealInput;
  summary: { noi: number; capPct: number; irrPct: number; dscr: number; maxOffer: number };
  memo?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UsageEvent {
  id: string;
  userId: string;
  kind: "memo" | "search";
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  live: boolean; // false when template memo (no LLM call)
  period: string;
  createdAt: string;
}

export interface User {
  id: string; // = normalized email in v1.1 (Supabase: auth.users.id)
  email: string;
  name?: string;
  planId: string;
  stripeCustomerId?: string;
  onboardedAt?: string | null;
  createdAt?: string;
  lastLoginAt?: string;
  grokToken?: string;
  grokConnectedAt?: string;
  grokLastSeenAt?: string;
  distressedSeenAt?: string; // last time the user opened Distressed
}

interface DbShape {
  users: User[];
  deals: SavedDeal[];
  comps: Comp[];
  distressed: DistressedDeal[];
  usage: UsageEvent[];
  searches: SavedSearch[];
  notifications: AppNotification[];
  /** email → scrypt hash; kept apart from User so it never reaches the client */
  passwords?: Record<string, string>;
}

export interface Store {
  getUser(id: string): Promise<User>;
  ensureUser(email: string, name: string): Promise<User>;
  /** The stored password hash, or undefined when there is no such user or no password yet. */
  getPasswordHash(email: string): Promise<{ exists: boolean; hash?: string }>;
  /** Create the account, or set the password on an existing account that has none yet. */
  registerUser(email: string, name: string, passwordHash: string): Promise<User>;
  setOnboarded(userId: string, done: boolean): Promise<void>;
  setPlan(userId: string, planId: string): Promise<void>;
  listDeals(userId: string): Promise<SavedDeal[]>;
  getDeal(userId: string, id: string): Promise<SavedDeal | undefined>;
  upsertDeal(d: SavedDeal): Promise<SavedDeal>;
  deleteDeal(userId: string, id: string): Promise<void>;
  listComps(): Promise<Comp[]>;
  addComps(c: Comp[]): Promise<void>;
  clearComps(): Promise<void>;
  listDistressed(userId?: string, filter?: DistressedFilter): Promise<DistressedDeal[]>;
  getGrokToken(userId: string, rotate?: boolean): Promise<string>;
  userByGrokToken(token: string): Promise<User | undefined>;
  markGrokSeen(userId: string): Promise<void>;
  listSearches(userId: string): Promise<SavedSearch[]>;
  listAllSearches(): Promise<SavedSearch[]>;
  getSearch(userId: string, id: string): Promise<SavedSearch | undefined>;
  upsertSearch(s: SavedSearch): Promise<SavedSearch>;
  deleteSearch(userId: string, id: string): Promise<void>;
  deleteUserData(userId: string): Promise<void>;
  /** Add leads AND create notifications for matching saved searches. */
  ingestLeads(d: DistressedDeal[]): Promise<{ added: number; duplicates: number; notified: number }>;
  listNotifications(userId: string): Promise<AppNotification[]>;
  markNotificationsRead(userId: string): Promise<void>;
  markDistressedSeen(userId: string): Promise<string | undefined>;
  addDistressed(d: DistressedDeal[]): Promise<{ added: number; duplicates: number }>;
  deleteDistressed(id: string, userId?: string): Promise<void>;
  addUsage(u: UsageEvent): Promise<void>;
  usageForPeriod(userId: string, period?: string): Promise<UsageEvent[]>;
}


const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), "data", "db.json");

function empty(): DbShape {
  return { users: [], deals: [], comps: [], distressed: [], usage: [], searches: [], notifications: [] };
}

function safe<T>(fn: () => T[]): T[] {
  try { return fn(); } catch { return []; }
}

class JsonStore implements Store {
  private read(): DbShape {
    if (!fs.existsSync(DB_PATH)) {
      // First run: seed clearly-labeled EXAMPLE comps and distressed deals.
      const seeded = { ...empty(), comps: safe(sampleComps), distressed: safe(sampleDistressed) };
      this.write(seeded);
      return seeded;
    }
    try {
      const j = JSON.parse(fs.readFileSync(DB_PATH, "utf8")) as Partial<DbShape>;
      return { ...empty(), ...j };
    } catch {
      return empty();
    }
  }
  private write(db: DbShape) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const tmp = DB_PATH + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
    fs.renameSync(tmp, DB_PATH);
  }
  private tx<T>(fn: (db: DbShape) => T): T {
    const db = this.read();
    const r = fn(db);
    this.write(db);
    return r;
  }
  async getUser(id: string) {
    return this.read().users.find((u) => u.id === id) ?? { id, email: `${id}@local`, planId: DEFAULT_PLAN_ID };
  }
  async getPasswordHash(email: string) {
    return this.tx((db) => ({ exists: db.users.some((x) => x.id === email), hash: db.passwords?.[email] }));
  }

  async registerUser(email: string, name: string, passwordHash: string) {
    const u = await this.ensureUser(email, name);
    await this.tx((db) => { db.passwords = { ...(db.passwords ?? {}), [email]: passwordHash }; });
    return u;
  }

  async ensureUser(email: string, name: string) {
    return this.tx((db) => {
      const now = new Date().toISOString();
      let u = db.users.find((x) => x.id === email);
      if (!u) {
        u = { id: email, email, name, planId: DEFAULT_PLAN_ID, onboardedAt: null, createdAt: now, lastLoginAt: now };
        db.users.push(u);
      } else {
        u.name = name || u.name;
        u.lastLoginAt = now;
      }
      return u;
    });
  }
  async setOnboarded(userId: string, done: boolean) {
    this.tx((db) => {
      const u = db.users.find((x) => x.id === userId);
      if (u) u.onboardedAt = done ? new Date().toISOString() : null;
    });
  }
  async setPlan(userId: string, planId: string) {
    this.tx((db) => {
      const u = db.users.find((x) => x.id === userId);
      if (u) u.planId = planId;
      else db.users.push({ id: userId, email: `${userId}@local`, planId });
    });
  }
  async listDeals(userId: string) {
    return this.read().deals.filter((d) => d.userId === userId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  async getDeal(userId: string, id: string) {
    return this.read().deals.find((d) => d.userId === userId && d.id === id);
  }
  async upsertDeal(d: SavedDeal) {
    return this.tx((db) => {
      const i = db.deals.findIndex((x) => x.id === d.id);
      if (i >= 0) db.deals[i] = d;
      else db.deals.push(d);
      return d;
    });
  }
  async deleteDeal(userId: string, id: string) {
    this.tx((db) => { db.deals = db.deals.filter((d) => !(d.userId === userId && d.id === id)); });
  }
  async listComps() { return this.read().comps; }
  async addComps(c: Comp[]) { this.tx((db) => { db.comps.push(...c); }); }
  async clearComps() { this.tx((db) => { db.comps = []; }); }
  async listDistressed(userId?: string, filter?: DistressedFilter) {
    const rows = this.read().distressed
      .filter((d) => !userId || !d.userId || d.userId === userId)
      .sort((a, b) => (b.receivedAt || b.filingDate || "").localeCompare(a.receivedAt || a.filingDate || ""));
    return filterDistressed(rows, filter);
  }
  async addDistressed(d: DistressedDeal[]) {
    return this.tx((db) => {
      let added = 0, duplicates = 0;
      for (const x of d) {
        const i = db.distressed.findIndex((y) => y.caseNumber === x.caseNumber && y.county.toLowerCase() === x.county.toLowerCase() && (y.userId ?? "") === (x.userId ?? ""));
        if (i >= 0) { db.distressed[i] = { ...x, id: db.distressed[i].id }; duplicates++; }
        else { db.distressed.push(x); added++; }
      }
      return { added, duplicates };
    });
  }
  async deleteDistressed(id: string, userId?: string) { this.tx((db) => { db.distressed = db.distressed.filter((d) => !(d.id === id && (!userId || !d.userId || d.userId === userId))); }); }
  async getGrokToken(userId: string, rotate = false) {
    return this.tx((db) => {
      let u = db.users.find((x) => x.id === userId);
      if (!u) { u = { id: userId, email: userId, planId: DEFAULT_PLAN_ID }; db.users.push(u); }
      if (!u.grokToken || rotate) { u.grokToken = newGrokToken(); if (rotate) { u.grokConnectedAt = undefined; u.grokLastSeenAt = undefined; } }
      return u.grokToken;
    });
  }
  async userByGrokToken(token: string) {
    return token ? this.read().users.find((u) => !!u.grokToken && u.grokToken === token) : undefined;
  }
  async markGrokSeen(userId: string) {
    this.tx((db) => {
      const u = db.users.find((x) => x.id === userId);
      if (!u) return;
      const now = new Date().toISOString();
      u.grokLastSeenAt = now;
      u.grokConnectedAt = u.grokConnectedAt || now;
    });
  }
  async listSearches(userId: string) { return this.read().searches.filter((s) => s.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
  async listAllSearches() { return this.read().searches; }
  async getSearch(userId: string, id: string) { return this.read().searches.find((s) => s.userId === userId && s.id === id); }
  async upsertSearch(s: SavedSearch) {
    return this.tx((db) => {
      const i = db.searches.findIndex((x) => x.id === s.id && x.userId === s.userId);
      if (i >= 0) db.searches[i] = s; else db.searches.push(s);
      return s;
    });
  }
  async deleteSearch(userId: string, id: string) { this.tx((db) => { db.searches = db.searches.filter((s) => !(s.userId === userId && s.id === id)); }); }
  async ingestLeads(d: DistressedDeal[]) {
    const r = await this.addDistressed(d);
    return this.tx((db) => {
      const existing = new Set(db.notifications.map((x) => `${x.userId}|${x.key}`));
      // re-resolve stored ids (duplicates keep their original id)
      const stored = d.map((x) => db.distressed.find((y) => y.caseNumber === x.caseNumber && y.county.toLowerCase() === x.county.toLowerCase() && (y.userId ?? "") === (x.userId ?? "")) ?? x);
      const notes = matchNotifications(stored, db.searches, existing);
      db.notifications.push(...notes);
      if (db.notifications.length > 2000) db.notifications = db.notifications.slice(-2000);
      return { ...r, notified: notes.length };
    });
  }
  async listNotifications(userId: string) { return this.read().notifications.filter((x) => x.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50); }
  async markNotificationsRead(userId: string) { this.tx((db) => { for (const x of db.notifications) if (x.userId === userId) x.read = true; }); }
  async markDistressedSeen(userId: string) {
    return this.tx((db) => {
      const u = db.users.find((x) => x.id === userId);
      const prev = u?.distressedSeenAt;
      if (u) u.distressedSeenAt = new Date().toISOString();
      return prev;
    });
  }
  async deleteUserData(userId: string) {
    this.tx((db) => {
      db.notifications = db.notifications.filter((x) => x.userId !== userId);
      db.users = db.users.filter((u) => u.id !== userId);
      db.deals = db.deals.filter((d) => d.userId !== userId);
      db.searches = db.searches.filter((s) => s.userId !== userId);
      db.distressed = db.distressed.filter((d) => d.userId !== userId);
      db.usage = db.usage.filter((u) => u.userId !== userId);
    });
  }
  async addUsage(u: UsageEvent) { this.tx((db) => { db.usage.push(u); }); }
  async usageForPeriod(userId: string, period = currentPeriod()) {
    return this.read().usage.filter((u) => u.userId === userId && u.period === period);
  }
}

let store: Store | null = null;
export function getStore(): Store {
  if (!store) {
    const useSupabase = !process.env.VITEST && !!process.env.SUPABASE_URL && !!(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
    store = useSupabase ? new SupabaseStore() : new JsonStore();
  }
  return store;
}

// Auth lives in lib/auth.ts (signed session cookie after email + password sign-in); user id = email.

export const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
