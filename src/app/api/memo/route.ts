import { analyze, maxOffer, stressTests, DealInput } from "@/lib/underwriting";
import { generateMemo } from "@/lib/llm";
import { getStore, newId } from "@/lib/db";
import { getPlan, currentPeriod, estimateCostUsd } from "@/lib/plans";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

export const POST = withUser(async (userId: string, req: Request) => {
  const body = await req.json().catch(() => null);
  const deal = body?.deal as DealInput | undefined;
  if (!deal || !Array.isArray(deal.unitMix) || !(deal.purchasePrice > 0)) return bad("deal with unitMix and purchasePrice required");
  const store = getStore();
  const [user, usageRows] = await Promise.all([store.getUser(userId), store.usageForPeriod(userId)]);
  const plan = getPlan(user.planId);
  const used = usageRows.filter((u) => u.live).length;
  const hasKey = !!process.env.LLM_API_KEY;
  if (hasKey && used >= plan.memosPerMonth) return bad(`Monthly AI memo limit reached (${plan.memosPerMonth} on ${plan.name}). Upgrade or buy a credit pack.`, 402);

  // Recompute server-side — never trust client numbers.
  const results = analyze(deal);
  const ctx = { deal, results, maxOffer: maxOffer(deal), stress: stressTests(deal), market: body?.market ?? undefined, distressed: body?.distressed ?? null };
  const r = await generateMemo(ctx);
  const event = {
    id: newId("u"), userId, kind: "memo" as const, model: r.model,
    promptTokens: r.promptTokens, completionTokens: r.completionTokens, totalTokens: r.totalTokens,
    costUsd: estimateCostUsd(r.promptTokens, r.completionTokens), live: r.live, period: currentPeriod(), createdAt: new Date().toISOString(),
  };
  await store.addUsage(event);
  if (body?.dealId) {
    const d = await store.getDeal(userId, body.dealId);
    if (d) await store.upsertDeal({ ...d, memo: r.memo, updatedAt: new Date().toISOString() });
  }
  return json({ memo: r.memo, live: r.live, notice: r.notice, usage: event, credits: { used: used + (r.live ? 1 : 0), limit: plan.memosPerMonth } });
});
