import { getStore, newId } from "@/lib/db";
import { validateSearch, buildSearchPrompt, publicBaseUrl } from "@/lib/grok";
import { json, bad, withUser } from "@/lib/http";
import { canAutoAlert } from "@/lib/plans";
export const dynamic = "force-dynamic";

export const GET = withUser(async (uid: string, req: Request) => {
  const store = getStore();
  const [token, user, searches] = await Promise.all([store.getGrokToken(uid), store.getUser(uid), store.listSearches(uid)]);
  const base = publicBaseUrl(req.headers);
  return json({ autoAlertsAllowed: canAutoAlert(user.planId), aiSearch: !!process.env.LLM_API_KEY, searches: searches.map((s) => ({ ...s, prompt: buildSearchPrompt(s, base, token) })) });
});
export const POST = withUser(async (uid: string, req: Request) => {
  const body = await req.json().catch(() => null);
  if (!body) return bad("JSON body required");
  const v = validateSearch(body);
  if (!v.ok) return bad(v.error);
  const store = getStore();
  const [user, existing] = await Promise.all([store.getUser(uid), body.id ? store.getSearch(uid, String(body.id)) : Promise.resolve(undefined)]);
  const allowed = canAutoAlert(user.planId);
  let notice = "";
  if (v.value.autoAlerts && !allowed) { v.value.autoAlerts = false; notice = "Auto-alerts are included with Pro and Team. Saved without auto-alerts."; }
  const s = await store.upsertSearch({ ...(existing ?? {}), ...v.value, id: existing?.id ?? newId("s"), userId: uid, createdAt: existing?.createdAt ?? new Date().toISOString() });
  return json({ search: { ...s, prompt: buildSearchPrompt(s, publicBaseUrl(req.headers), await store.getGrokToken(uid)) }, notice });
});
