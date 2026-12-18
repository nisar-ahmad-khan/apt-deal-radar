import { getStore } from "@/lib/db";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
/** Called when the user opens Distressed: returns how many leads arrived since the last visit, then stamps the visit. */
export const POST = withUser(async (uid: string) => {
  const store = getStore();
  const [prev, leads, searches, notes] = await Promise.all([
    store.markDistressedSeen(uid),
    store.listDistressed(uid),
    store.listSearches(uid),
    store.listNotifications(uid),
  ]);
  const newSince = prev ? leads.filter((l) => l.receivedAt > prev && (l.userId === uid || searches.length === 0)) : [];
  const unread = notes.filter((n) => !n.read).length;
  return json({ previousVisit: prev ?? null, newLeads: newSince.length, newIds: newSince.map((l) => l.id), unreadMatches: unread });
});
