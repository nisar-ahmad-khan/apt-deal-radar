import crypto from "crypto";
import { getStore } from "@/lib/db";
import { json, bad } from "@/lib/http";
export const dynamic = "force-dynamic";

/** Verifies Stripe-Signature (v1 HMAC-SHA256) and activates the plan on checkout.session.completed. */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json({ ignored: true, reason: "STRIPE_WEBHOOK_SECRET not set" });
  const payload = await req.text();
  const sig = req.headers.get("stripe-signature") ?? "";
  const parts = Object.fromEntries(sig.split(",").map((p) => p.split("=") as [string, string]));
  const expected = crypto.createHmac("sha256", secret).update(`${parts.t}.${payload}`).digest("hex");
  if (!parts.v1 || parts.v1.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(parts.v1), Buffer.from(expected))) return bad("bad signature", 400);
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return bad("stale signature", 400);
  const evt = JSON.parse(payload);
  if (evt.type === "checkout.session.completed") {
    const s = evt.data.object;
    if (s.client_reference_id) await getStore().setPlan(s.client_reference_id, s.metadata?.planId ?? "pro");
  }
  return json({ received: true });
}
