import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { isValidInvite, normalizeEmail, signSession, sessionSecret, SESSION_COOKIE, SESSION_MAX_AGE, inviteCodes } from "@/lib/session";
export const dynamic = "force-dynamic";

// naive in-memory rate limit: 10 attempts / 10 min per IP
const attempts = new Map<string, { n: number; t: number }>();

export async function POST(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  const a = attempts.get(ip);
  const now = Date.now();
  if (a && now - a.t < 600_000 && a.n >= 10) return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  const body = await req.json().catch(() => ({}));
  const name = String(body.name ?? "").trim().slice(0, 80);
  const email = normalizeEmail(String(body.email ?? ""));
  const code = String(body.code ?? "");
  const secret = sessionSecret();
  if (!secret) return NextResponse.json({ error: "Server is missing SESSION_SECRET." }, { status: 500 });
  if (!inviteCodes().length) return NextResponse.json({ error: "Private beta is not open yet (no invite codes configured)." }, { status: 503 });
  if (!name) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  if (!email) return NextResponse.json({ error: "Please enter a valid email." }, { status: 400 });
  if (!isValidInvite(code)) {
    attempts.set(ip, { n: (a && now - a.t < 600_000 ? a.n : 0) + 1, t: a && now - a.t < 600_000 ? a.t : now });
    return NextResponse.json({ error: "That invite code isn't valid." }, { status: 401 });
  }
  attempts.delete(ip);
  const user = await getStore().ensureUser(email, name);
  const token = await signSession({ email, name }, secret);
  const res = NextResponse.json({ ok: true, onboarded: !!user.onboardedAt });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES,
  });
  return res;
}
