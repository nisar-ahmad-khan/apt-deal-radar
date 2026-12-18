import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession, sessionSecret, SessionUser } from "./session";

/** Current signed-in tester (server only). Swap this for Supabase Auth later. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const c = await cookies();
  return verifySession(c.get(SESSION_COOKIE)?.value, sessionSecret());
}

export class Unauthorized extends Error {}

/** Returns the user id (email) or throws Unauthorized. */
export async function requireUserId(): Promise<string> {
  const u = await getSessionUser();
  if (!u) throw new Unauthorized("sign in required");
  return u.email;
}
