import { getStore } from "@/lib/db";
import { json, bad, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export const GET = withUser(async (uid: string, _: Request, { params }: Ctx) => {
  const id = (await params).id;
  const d = (await getStore().listDistressed(uid)).find((x) => x.id === id);
  return d ? json({ deal: d }) : bad("not found", 404);
});
export const DELETE = withUser(async (uid: string, _: Request, { params }: Ctx) => {
  await getStore().deleteDistressed((await params).id, uid);
  return json({ ok: true });
});
