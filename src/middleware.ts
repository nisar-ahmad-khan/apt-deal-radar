import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, sessionSecret } from "@/lib/session";
import { siteLocked } from "@/lib/siteLock";

const PUBLIC_PAGES = new Set(["/", "/login", "/signup", "/privacy", "/terms"]);
const AUTH_PAGES = new Set(["/login", "/signup"]);
const PUBLIC_API = new Set(["/api/auth/login", "/api/auth/register", "/api/auth/logout", "/api/stripe/webhook", "/api/grok/ping", "/api/alerts/run"]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Site lock: only the "Building something amazing" page is reachable.
  if (siteLocked()) {
    if (pathname === "/") return NextResponse.next();
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "This site is not open yet." }, { status: 503 });
    const home = req.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    return NextResponse.redirect(home);
  }
  if (AUTH_PAGES.has(pathname)) {
    // Already signed in: skip the form and go where they were headed.
    if (!(await verifySession(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret()))) return NextResponse.next();
    const next = req.nextUrl.searchParams.get("next");
    const url = req.nextUrl.clone();
    url.pathname = next && next.startsWith("/") && !next.startsWith("//") ? next.split("?")[0] : "/";
    url.search = next && next.includes("?") && next.startsWith("/") && !next.startsWith("//") ? `?${next.split("?").slice(1).join("?")}` : "";
    return NextResponse.redirect(url);
  }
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
  matcher: ["/((?!_next/static|_next/image|favicon|icon|apple-touch-icon|logo|manifest\\.webmanifest|sw\\.js|samples/|screenshots/|\\.well-known/|robots\\.txt).*)"],
};
