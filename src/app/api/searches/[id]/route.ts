import { getStore } from "@/lib/db";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };
export const DELETE = withUser(async (uid: string, _: Request, { params }: Ctx) => {
  await getStore().deleteSearch(uid, (await params).id);
  return json({ ok: true });
});
