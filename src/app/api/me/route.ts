import { getStore } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { json, bad } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  const s = await getSessionUser();
  if (!s) return bad("sign in required", 401);
  const u = await getStore().ensureUser(s.email, s.name);
  return json({ email: u.email, name: u.name, onboarded: !!u.onboardedAt, planId: u.planId });
}
