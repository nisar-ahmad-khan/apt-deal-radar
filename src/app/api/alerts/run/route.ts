import { getStore } from "@/lib/db";
import { dueForAlert } from "@/lib/grok";
import { canAutoAlert } from "@/lib/plans";
import { runLeadSearch } from "@/lib/leadSearch";
import { safeEqual } from "@/lib/distressed";
import { json, bad } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Auto-alerts runner (Pro/Team). Call once a day from a scheduler, e.g. Vercel Cron (vercel.json),
 * which sends `Authorization: Bearer $CRON_SECRET`. Checks each due saved search for new public filings
 * and creates in-app notifications for new matches. Only runs with a real AI search key — never example data.
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!secret || !safeEqual(auth, secret)) return bad("unauthorized", 401);
  const store = getStore();
  const [searches, allUsers] = await Promise.all([store.listAllSearches(), Promise.resolve(new Map<string, string>())]);
  for (const s of searches) if (!allUsers.has(s.userId)) allUsers.set(s.userId, (await store.getUser(s.userId)).planId);
  const due = dueForAlert(searches, (uid) => allUsers.get(uid) ?? "trial", canAutoAlert).slice(0, Number(process.env.ALERTS_MAX_PER_RUN ?? 25));
  if (!process.env.LLM_API_KEY) return json({ ok: true, checked: 0, due: due.length, note: "LLM_API_KEY not set — auto-alerts rely on Grok Bot pushes only." });
  let notified = 0, added = 0;
  for (const s of due) {
    const run = await runLeadSearch(s);
    const r = await store.ingestLeads(run.leads);
    notified += r.notified; added += r.added;
    await store.upsertSearch({ ...s, lastRunAt: new Date().toISOString(), lastRunNote: `Auto-alert check: ${run.notice}` });
  }
  return json({ ok: true, checked: due.length, added, notified });
}
export const GET = handle;
export const POST = handle;
