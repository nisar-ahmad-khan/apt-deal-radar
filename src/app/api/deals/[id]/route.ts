import { getStore } from "@/lib/db";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = withUser(async (uid: string, _: Request, { params }: Ctx) => {
  const d = await getStore().getDeal(uid, (await params).id);
  return d ? json({ deal: d }) : bad("not found", 404);
});
export const PATCH = withUser(async (uid: string, req: Request, { params }: Ctx) => {
  const store = getStore();
  const d = await store.getDeal(uid, (await params).id);
  if (!d) return bad("not found", 404);
  const body = await req.json().catch(() => ({}));
  const allowed = ["lead", "underwriting", "offer", "under-contract", "passed", "closed"];
  if (body.status && !allowed.includes(body.status)) return bad("invalid status");
  return json({ deal: await store.upsertDeal({ ...d, status: body.status ?? d.status, updatedAt: new Date().toISOString() }) });
});
export const DELETE = withUser(async (uid: string, _: Request, { params }: Ctx) => {
  await getStore().deleteDeal(uid, (await params).id);
  return json({ ok: true });
});
