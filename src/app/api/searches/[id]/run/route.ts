import { getStore } from "@/lib/db";
import { runLeadSearch } from "@/lib/leadSearch";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };
/** On-demand only (user taps Refresh / Run now). Never scheduled server-side. Not billed per run. */
export const POST = withUser(async (uid: string, _: Request, { params }: Ctx) => {
  const store = getStore();
  const s = await store.getSearch(uid, (await params).id);
  if (!s) return bad("search not found", 404);
  const run = await runLeadSearch(s);
  const r = await store.ingestLeads(run.leads);
  await store.upsertSearch({ ...s, lastRunAt: new Date().toISOString(), lastRunNote: run.notice });
  return json({ found: run.leads.length, added: r.added, updated: r.duplicates, notified: r.notified, live: run.live, notice: run.notice });
});
