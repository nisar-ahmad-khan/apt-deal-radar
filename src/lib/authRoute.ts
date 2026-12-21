import { NextResponse } from "next/server";
import { signSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";

/** Naive in-memory rate limit per IP + action: `max` attempts per 10 minutes. */
const attempts = new Map<string, { n: number; t: number }>();
const WINDOW = 600_000;

export function clientIp(req: Request): string {
  return req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}
export function tooManyAttempts(key: string, max: number): boolean {
  const a = attempts.get(key);
  return !!a && Date.now() - a.t < WINDOW && a.n >= max;
}
export function recordAttempt(key: string): void {
  const a = attempts.get(key), now = Date.now();
  attempts.set(key, a && now - a.t < WINDOW ? { n: a.n + 1, t: a.t } : { n: 1, t: now });
}
export function clearAttempts(key: string): void {
  attempts.delete(key);
}

export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Thrown when the database has no users.password_hash column yet (migration not run). */
export class AccountsNotReadyError extends Error {
  constructor() { super("users.password_hash is missing: run supabase/add_user_passwords.sql"); }
}
/** Runs an auth handler, turning a missing migration into a clear message instead of a 500. */
export async function guarded(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AccountsNotReadyError) {
      console.error(e.message);
      return fail("Accounts aren't switched on yet on this server. Please try again later.", 503);
    }
    throw e;
  }
}

/** JSON response that also signs the user in. */
export async function signedIn(user: { email: string; name: string }, secret: string, body: Record<string, unknown> = { ok: true }) {
  const res = NextResponse.json(body);
  res.cookies.set(SESSION_COOKIE, await signSession(user, secret), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES,
  });
  return res;
}
