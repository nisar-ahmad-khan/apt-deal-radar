/**
 * Signed session cookie (HMAC-SHA256, Web Crypto) — works in middleware (edge) and route handlers.
 * Replaceable by Supabase Auth later: only middleware.ts and lib/auth.ts depend on this file.
 */
export const SESSION_COOKIE = "yw_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface SessionUser {
  email: string;
  name: string;
  iat: number;
  exp: number;
}

export function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 16) return s;
  if (process.env.NODE_ENV !== "production") return "dev-only-insecure-session-secret";
  return null;
}

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64url = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function timingSafeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function signSession(user: { email: string; name: string }, secret: string, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  const payload: SessionUser = { email: user.email, name: user.name, iat, exp: iat + SESSION_MAX_AGE };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(secret, body)}`;
}

export async function verifySession(token: string | undefined | null, secret: string | null, now = Date.now()): Promise<SessionUser | null> {
  if (!token || !secret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!timingSafeEq(sig, await hmac(secret, body))) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionUser;
    if (!p.email || p.exp * 1000 < now) return null;
    return p;
  } catch {
    return null;
  }
}

/** Invite codes from env INVITE_CODES (comma separated), case-insensitive. */
export function inviteCodes(): string[] {
  return (process.env.INVITE_CODES || "").split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
}
export function isValidInvite(code: string): boolean {
  const c = code.trim().toUpperCase();
  return !!c && inviteCodes().some((x) => timingSafeEq(x, c));
}

export function normalizeEmail(e: string): string | null {
  const s = e.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 200 ? s : null;
}
