import { getStore } from "@/lib/db";
import { normalizeEmail, sessionSecret } from "@/lib/session";
import { hashPassword, passwordProblem } from "@/lib/password";
import { clientIp, tooManyAttempts, recordAttempt, fail, signedIn, guarded } from "@/lib/authRoute";
export const dynamic = "force-dynamic";

/** Create an account with name, email and password, and sign in. */
export async function POST(req: Request) {
  return guarded(() => register(req));
}

async function register(req: Request): Promise<Response> {
  const key = `register:${clientIp(req)}`;
  if (tooManyAttempts(key, 10)) return fail("Too many sign-ups from this network. Try again in a few minutes.", 429);
  const secret = sessionSecret();
  if (!secret) return fail("Server is missing SESSION_SECRET.", 500);

  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  if (!name) return fail("Please enter your name.", 400);
  if (!email) return fail("Please enter a valid email.", 400);
  const problem = passwordProblem(password);
  if (problem) return fail(problem, 400);

  recordAttempt(key);
  const store = getStore();
  const { hash } = await store.getPasswordHash(email);
  if (hash) return fail("An account with this email already exists. Sign in instead.", 409);
  // An account from the old invite-code beta (no password yet) is taken over here.
  await store.registerUser(email, name, await hashPassword(password));
  return signedIn({ email, name }, secret);
}
