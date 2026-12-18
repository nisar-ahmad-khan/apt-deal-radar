"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { CreditsMeter } from "./CreditsMeter";
import { NotificationBell } from "./NotificationBell";
import { replayTour } from "./Onboarding";

const MAIN = [
  ["/app", "Underwrite", "🧮"],
  ["/app/distressed", "Distressed", "🔎"],
  ["/app/comps", "Comps", "🏘️"],
  ["/app/deals", "Pipeline", "📋"],
] as const;
const MORE = [
  ["/app/grok", "Connect Grok Bot"],
  ["/app/market", "Market data"],
  ["/app/construction", "Build cost"],
  ["/app/account", "Plan & usage"],
] as const;

const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

export function AppNav() {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const signOut = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; };
  return (
    <>
      <header className="sticky top-0 z-30 text-white shadow" style={{ background: "var(--brand)" }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/app" className="min-h-11 flex items-center"><Logo light size={30} /></Link>
          <div className="flex items-center gap-3">
            <CreditsMeter />
            <NotificationBell />
            <button aria-label="Menu" onClick={() => setMenu(true)} className="flex h-11 w-11 items-center justify-center rounded-lg text-2xl hover:bg-white/10">☰</button>
          </div>
        </div>
        <nav className="mx-auto hidden max-w-7xl gap-1 px-2 pb-1 text-sm md:flex">
          {[...MAIN.map(([h, l]) => [h, l]), ...MORE].map(([href, label]) => (
            <Link key={href} href={href} className={`whitespace-nowrap rounded-t-md px-3 py-2 font-medium ${isActive(path, href) ? "bg-slate-50 text-slate-900" : "text-slate-200 hover:bg-white/10"}`}>{label}</Link>
          ))}
        </nav>
      </header>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {MAIN.map(([href, label, icon]) => (
          <Link key={href} href={href} className={`flex min-h-16 flex-col items-center justify-center text-[11px] font-semibold ${isActive(path, href) ? "text-[color:var(--brand)]" : "text-slate-400"}`}>
            <span className="text-xl" aria-hidden>{icon}</span>{label}
          </Link>
        ))}
        <button onClick={() => setMenu(true)} className="flex min-h-16 flex-col items-center justify-center text-[11px] font-semibold text-slate-400"><span className="text-xl" aria-hidden>☰</span>More</button>
      </nav>

      {menu && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={() => setMenu(false)}>
          <div className="h-full w-80 max-w-[85%] overflow-y-auto bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between"><span className="font-bold">Menu</span><button aria-label="Close" className="h-11 w-11 text-2xl" onClick={() => setMenu(false)}>×</button></div>
            <div className="flex flex-col">
              {[...MAIN.map(([h, l]) => [h, l]), ...MORE].map(([href, label]) => (
                <Link key={href} href={href} onClick={() => setMenu(false)} className={`flex min-h-12 items-center rounded-lg px-3 font-medium ${isActive(path, href) ? "bg-slate-100" : "hover:bg-slate-50"}`}>{label}</Link>
              ))}
              <hr className="my-3" />
              <button className="flex min-h-12 items-center rounded-lg px-3 text-left font-medium hover:bg-slate-50" onClick={() => { setMenu(false); replayTour(); }}>Replay welcome tour</button>
              <Link href="/privacy" onClick={() => setMenu(false)} className="flex min-h-12 items-center rounded-lg px-3 font-medium hover:bg-slate-50">Privacy</Link>
              <Link href="/terms" onClick={() => setMenu(false)} className="flex min-h-12 items-center rounded-lg px-3 font-medium hover:bg-slate-50">Terms</Link>
              <button className="flex min-h-12 items-center rounded-lg px-3 text-left font-medium text-rose-700 hover:bg-rose-50" onClick={signOut}>Sign out</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
