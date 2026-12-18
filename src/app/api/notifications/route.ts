import { getStore } from "@/lib/db";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
export const GET = withUser(async (uid: string) => {
  const list = await getStore().listNotifications(uid);
  return json({ notifications: list, unread: list.filter((n) => !n.read).length });
});
/** Mark all read. */
export const POST = withUser(async (uid: string) => { await getStore().markNotificationsRead(uid); return json({ ok: true }); });
