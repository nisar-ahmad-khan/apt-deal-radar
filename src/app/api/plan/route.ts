import { getStore } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

/** DEMO ONLY: switch plan locally when Stripe isn't configured. Disabled once STRIPE_SECRET_KEY is set. */
export const POST = withUser(async (uid: string, req: Request) => {
  if (process.env.STRIPE_SECRET_KEY) return bad("Plan changes go through Stripe when it is configured", 403);
  const { planId } = await req.json().catch(() => ({}));
  const plan = getPlan(planId);
  await getStore().setPlan(uid, plan.id);
  return json({ plan });
});
