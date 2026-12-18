/**
 * Cheap, server-side lead → saved-search matching (no LLM calls).
 * Produces in-app notifications; the client also shows a browser/PWA notification when permitted.
 */
import type { DistressedDeal } from "./distressed";
import { leadMatches, leadHeadline, type SavedSearch } from "./grok";

export interface AppNotification {
  id: string;
  userId: string;
  key: string; // dedupe: caseNumber|county
  title: string;
  body: string;
  leadId: string;
  searchId: string;
  read: boolean;
  createdAt: string;
}

export const leadKey = (l: Pick<DistressedDeal, "caseNumber" | "county">) => `${l.caseNumber}|${(l.county || "").toLowerCase()}`;

let n = 0;
/**
 * For each lead, notify each user whose saved search matches (area + buy box).
 * A lead owned by a user (userId set) only notifies that user; shared leads (Wren feed) can notify anyone.
 * `existingKeys` = set of `${userId}|${leadKey}` already notified (dedupe).
 */
export function matchNotifications(leads: DistressedDeal[], searches: SavedSearch[], existingKeys: Set<string>, now = new Date()): AppNotification[] {
  const out: AppNotification[] = [];
  const seen = new Set(existingKeys);
  for (const l of leads) {
    for (const s of searches) {
      if (l.userId && l.userId !== s.userId) continue;
      if (l.searchId && l.searchId !== s.id && l.userId === s.userId) {
        // tagged for another search of the same user: still fine to match by buy box
      }
      if (!(l.searchId === s.id || leadMatches(s, l))) continue;
      const key = leadKey(l);
      const dk = `${s.userId}|${key}`;
      if (seen.has(dk)) continue;
      seen.add(dk);
      out.push({
        id: `n_${now.getTime().toString(36)}_${(n++).toString(36)}`,
        userId: s.userId,
        key,
        title: `New lead in "${s.name}"`,
        body: leadHeadline(l, now.toISOString().slice(0, 10)),
        leadId: l.id,
        searchId: s.id,
        read: false,
        createdAt: now.toISOString(),
      });
    }
  }
  return out;
}
