import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, sessionSecret } from "@/lib/session";

const PUBLIC_PAGES = new Set(["/", "/login", "/privacy", "/terms"]);
const PUBLIC_API = new Set(["/api/auth/login", "/api/auth/logout", "/api/stripe/webhook", "/api/grok/ping", "/api/alerts/run"]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PAGES.has(pathname) || PUBLIC_API.has(pathname)) return NextResponse.next();
  // Lead webhook keeps its own auth (per-user Grok Bot token or shared Wren secret).
  if (pathname === "/api/distressed" && req.method === "POST") return NextResponse.next();

  const user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
  if (user) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next internals and public static files.
  matcher: ["/((?!_next/static|_next/image|favicon|icon|apple-touch-icon|logo\\.png|manifest\\.webmanifest|sw\\.js|samples/|screenshots/|\\.well-known/|robots\\.txt).*)"],
};
