import { getStore } from "@/lib/db";
import { parseDistressedFeed } from "@/lib/distressed";
import { sampleDistressed } from "@/data/samples";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

/** In-app upload (signed-in user). body: { text } (CSV or JSON) or { loadSample: true } */
export const POST = withUser(async (uid: string, req: Request) => {
  const body = await req.json().catch(() => null);
  const store = getStore();
  if (body?.loadSample) {
    const r = await store.ingestLeads(sampleDistressed());
    return json({ ...r, rejected: [] });
  }
  if (!body?.text) return bad("text required");
  try {
    const parsed = parseDistressedFeed(String(body.text), "upload");
    const r = await store.ingestLeads(parsed.ok.map((d) => ({ ...d, userId: uid })));
    return json({ ...r, rejected: parsed.errors });
  } catch (e) {
    return bad(`could not parse: ${(e as Error).message}`);
  }
});
