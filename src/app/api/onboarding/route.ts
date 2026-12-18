import { getStore } from "@/lib/db";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
/** body: { done: boolean } — done:false lets a user replay the tour on next load. */
export const POST = withUser(async (uid: string, req: Request) => {
  const { done = true } = await req.json().catch(() => ({}));
  await getStore().setOnboarded(uid, !!done);
  return json({ ok: true, onboarded: !!done });
});
