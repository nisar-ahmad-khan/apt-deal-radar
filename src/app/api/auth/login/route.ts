import { getStore } from "@/lib/db";
import { normalizeEmail, sessionSecret } from "@/lib/session";
import { hashPassword, verifyPassword } from "@/lib/password";
import { clientIp, tooManyAttempts, recordAttempt, clearAttempts, fail, signedIn, guarded } from "@/lib/authRoute";
export const dynamic = "force-dynamic";

const WRONG = "Email or password is incorrect.";
// Checked against when the email has no account, so both cases take the same time.
let dummy: Promise<string> | null = null;

/** Sign in with email and password. */
export async function POST(req: Request) {
  return guarded(() => login(req));
}

async function login(req: Request): Promise<Response> {
  const key = `login:${clientIp(req)}`;
  if (tooManyAttempts(key, 10)) return fail("Too many attempts. Try again in a few minutes.", 429);
  const secret = sessionSecret();
  if (!secret) return fail("Server is missing SESSION_SECRET.", 500);

  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  if (!email || !password) return fail("Enter your email and password.", 400);

  const store = getStore();
  const { exists, hash } = await store.getPasswordHash(email);
  const ok = await verifyPassword(password, hash ?? (await (dummy ??= hashPassword("not-a-real-password-1"))));
  if (!ok || !hash) {
    recordAttempt(key);
    // Accounts from the invite-code beta have no password yet: point them to sign-up.
    if (exists && !hash) return fail("This account doesn't have a password yet. Create one on the Sign up page with the same email.", 401);
    return fail(WRONG, 401);
  }
  clearAttempts(key);
  const user = await store.ensureUser(email, "");
  return signedIn({ email, name: user.name || email.split("@")[0] }, secret, { ok: true });
}
