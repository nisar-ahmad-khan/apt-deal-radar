import { getStore } from "@/lib/db";
import { parseDistressedFeed, safeEqual } from "@/lib/distressed";
import { isGrokToken } from "@/lib/grok";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

export const GET = withUser(async (uid: string, req: Request) => {
  const { searchParams } = new URL(req.url);
  const state = searchParams.get("state") || undefined;
  const months = Number(searchParams.get("months") || 0) || undefined;
  const caseType = searchParams.get("type") || undefined;
  return json({ deals: await getStore().listDistressed(uid, { state, maturityMonths: months, caseType }) });
});

/**
 * Lead webhook. Two kinds of auth:
 *  - Per-user Grok Bot token: `Authorization: Bearer ywg_…` → leads land in THAT user's account.
 *  - Shared Wren secret: `Authorization: Bearer <WREN_WEBHOOK_SECRET>` (or `X-Wren-Secret`) → shared feed.
 * Body: a JSON array of records, {"deals":[...]}, a single record, or CSV text (Content-Type: text/csv).
 * New leads are matched against saved searches (area + buy box) to create in-app notifications.
 */
export async function POST(req: Request) {
  const store = getStore();
  const auth = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? req.headers.get("x-wren-secret") ?? "";
  let userId: string | undefined;
  let origin: "webhook" | "grok-bot" = "webhook";
  if (isGrokToken(auth)) {
    const u = await store.userByGrokToken(auth);
    if (!u) return bad("unknown or revoked token — copy a fresh setup message from the YieldWren app", 401);
    userId = u.id;
    origin = "grok-bot";
  } else {
    const secret = process.env.WREN_WEBHOOK_SECRET;
    if (!secret) return bad("unauthorized", 401);
    if (!safeEqual(auth, secret)) return bad("unauthorized", 401);
  }
  const text = await req.text();
  if (text.length > 5_000_000) return bad("payload too large (5 MB max)", 413);
  let parsed;
  try {
    parsed = text.trim() ? parseDistressedFeed(text, origin) : { ok: [], errors: [] };
  } catch (e) {
    return bad(`could not parse body: ${(e as Error).message}`);
  }
  if (userId) {
    await store.markGrokSeen(userId);
    const mine = new Set((await store.listSearches(userId)).map((s) => s.id));
    parsed.ok = parsed.ok.map((d) => ({ ...d, userId, searchId: d.searchId && mine.has(d.searchId) ? d.searchId : undefined }));
  }
  const { added, duplicates, notified } = await store.ingestLeads(parsed.ok);
  const empty = !parsed.ok.length && !parsed.errors.length;
  return json({ ok: true, received: parsed.ok.length + parsed.errors.length, added, updated: duplicates, notified, rejected: parsed.errors }, parsed.ok.length || empty ? 200 : 422);
}
