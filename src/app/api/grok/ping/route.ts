import { getStore } from "@/lib/db";
import { isGrokToken } from "@/lib/grok";
import { json, bad } from "@/lib/http";
export const dynamic = "force-dynamic";
/** Grok Bot calls this with its per-user token to say "connected" (or "ran, found nothing"). */
export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!isGrokToken(token)) return bad("missing token", 401);
  const store = getStore();
  const u = await store.userByGrokToken(token);
  if (!u) return bad("unknown or revoked token", 401);
  await store.markGrokSeen(u.id);
  return json({ ok: true, message: "Connected to YieldWren." });
}
