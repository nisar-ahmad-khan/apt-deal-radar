import { getStore } from "@/lib/db";
import { getPlan, PLANS, CREDIT_PACKS, currentPeriod } from "@/lib/plans";
import { llmConfig } from "@/lib/llm";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = withUser(async (uid: string) => {
  const store = getStore();
  const [user, events] = await Promise.all([store.getUser(uid), store.usageForPeriod(uid)]);
  const plan = getPlan(user.planId);
  const live = events.filter((e) => e.live);
  const cfg = llmConfig();
  return json({
    user: { id: user.id, email: user.email, name: user.name, onboarded: !!user.onboardedAt },
    plan, plans: PLANS, creditPacks: CREDIT_PACKS, period: currentPeriod(),
    credits: { used: live.length, limit: plan.memosPerMonth, remaining: Math.max(0, plan.memosPerMonth - live.length) },
    tokens: { prompt: live.reduce((a, e) => a + e.promptTokens, 0), completion: live.reduce((a, e) => a + e.completionTokens, 0), total: live.reduce((a, e) => a + e.totalTokens, 0), costUsd: live.reduce((a, e) => a + e.costUsd, 0) },
    events: events.slice(-25).reverse(),
    llm: { configured: !!cfg.apiKey, baseUrl: cfg.baseUrl, model: cfg.model },
    stripe: { configured: !!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_PRICE_ID },
  });
});
