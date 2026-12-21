"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { SearchIcon, CalculatorIcon, ClipboardIcon, UserIcon } from "@/components/Icons";

/** The whole app is three steps: find a lead, analyze it, keep the ones worth pursuing. */
const TABS = [
  ["/app/distressed", "Leads", SearchIcon],
  ["/app", "Analyze", CalculatorIcon],
  ["/app/deals", "My deals", ClipboardIcon],
] as const;

const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [me, setMe] = useState<{ name?: string; email?: string } | null>(null);
  const [memos, setMemos] = useState<{ used: number; limit: number } | null>(null);
  useEffect(() => {
    fetch("/api/usage").then((r) => r.json()).then((j) => { setMe(j.user ?? {}); if (j.credits) setMemos(j.credits); }).catch(() => setMe({}));
  }, [open]);
  const signOut = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; };
  return (
    <div className="relative">
      <button aria-label="Account" onClick={() => setOpen((o) => !o)} className="flex h-11 w-11 items-center justify-center rounded-full text-xl hover:bg-slate-100"><UserIcon size={22} className="text-slate-700" /></button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl bg-white p-2 text-slate-800 shadow-xl">
            <div className="px-3 py-2">
              <p className="font-semibold">{me?.name || "Your account"}</p>
              {me?.email && <p className="truncate text-xs text-slate-500">{me.email}</p>}
              {memos && <p className="mt-1 text-xs text-slate-500">AI memos this month: {memos.used} of {memos.limit}</p>}
            </div>
            <hr className="my-1" />
            <Link href="/app/account" onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-slate-50">Account settings</Link>
            <Link href="/privacy" onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-slate-50">Privacy</Link>
            <Link href="/terms" onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-slate-50">Terms</Link>
            <button onClick={signOut} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-rose-700 hover:bg-rose-50">Sign out</button>
          </div>
        </>
      )}
    </div>
  );
}

export function AppNav() {
  const path = usePathname();
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2">
          <Link href="/" className="flex min-h-11 items-center"><Logo size={34} /></Link>
          <nav className="hidden gap-1 text-sm md:flex">
            {TABS.map(([href, label]) => (
              <Link key={href} href={href} className={`whitespace-nowrap rounded-lg px-4 py-2 font-semibold ${isActive(path, href) ? "text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`} style={isActive(path, href) ? { background: "var(--brand)" } : undefined}>{label}</Link>
            ))}
          </nav>
          <AccountMenu />
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map(([href, label, Icon]) => (
          <Link key={href} href={href} className={`flex min-h-16 flex-col items-center justify-center text-xs font-semibold ${isActive(path, href) ? "text-[color:var(--brand)]" : "text-slate-400"}`}>
            <Icon size={22} className="mb-0.5" />{label}
          </Link>
        ))}
      </nav>
    </>
  );
}
