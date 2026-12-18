import { getPlan } from "@/lib/plans";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

/** Creates a Stripe Checkout Session (subscription) via Stripe's REST API. No-ops when env is unset. */
export const POST = withUser(async (uid: string, req: Request) => {
  const body = await req.json().catch(() => ({}));
  const plan = getPlan(body.planId ?? "pro");
  if (plan.priceMonthly <= 0) return bad("plan is free");
  const key = process.env.STRIPE_SECRET_KEY;
  const price = process.env[plan.stripePriceEnv ?? "STRIPE_PRICE_ID"] || (plan.id === "pro" ? process.env.STRIPE_PRICE_ID : undefined);
  const origin = process.env.APP_URL || new URL(req.url).origin;
  if (!key || !price) {
    return json({ stub: true, message: `Stripe is not configured (set STRIPE_SECRET_KEY and ${plan.stripePriceEnv}). No charge was made. In demo mode you can activate ${plan.name} locally.` });
  }
  const form = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    success_url: `${origin}/app/account?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/app/account?checkout=cancel`,
    client_reference_id: uid,
    "metadata[planId]": plan.id,
    allow_promotion_codes: "true",
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  const j = await res.json();
  if (!res.ok) return bad(j?.error?.message ?? `Stripe error ${res.status}`, 502);
  return json({ url: j.url, id: j.id });
});
