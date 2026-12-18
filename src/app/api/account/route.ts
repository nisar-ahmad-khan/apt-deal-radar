import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { SESSION_COOKIE } from "@/lib/session";
import { withUser } from "@/lib/http";
export const dynamic = "force-dynamic";
/** Apple 5.1.1(v): in-app account deletion. Deletes the user, deals, searches, leads, notifications and usage; signs out. */
export const DELETE = withUser(async (uid: string) => {
  await getStore().deleteUserData(uid);
  const res = NextResponse.json({ ok: true, deleted: uid });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
});
