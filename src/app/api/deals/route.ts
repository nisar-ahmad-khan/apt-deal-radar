import { getStore, newId, SavedDeal } from "@/lib/db";
import type { DealInput } from "@/lib/underwriting";
import { summarize } from "@/lib/summary";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

export const GET = withUser(async (uid: string) => json({ deals: await getStore().listDeals(uid) }));

export const POST = withUser(async (uid: string, req: Request) => {
  const body = await req.json().catch(() => null);
  const input = body?.input as DealInput | undefined;
  if (!input?.unitMix) return bad("input required");
  const now = new Date().toISOString();
  const store = getStore();
  const existing = body.id ? await store.getDeal(uid, body.id) : undefined;
  const deal: SavedDeal = {
    id: existing?.id ?? newId("deal"),
    userId: uid,
    name: input.name || input.address || "Untitled deal",
    status: body.status ?? existing?.status ?? "underwriting",
    input,
    summary: summarize(input),
    memo: body.memo ?? existing?.memo,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  return json({ deal: await store.upsertDeal(deal) });
});
