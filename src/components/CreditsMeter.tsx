"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Usage = { plan: { name: string }; credits: { used: number; limit: number } };

export function CreditsMeter() {
  const [u, setU] = useState<Usage | null>(null);
  useEffect(() => {
    const load = () => fetch("/api/usage").then((r) => r.json()).then(setU).catch(() => {});
    load();
    window.addEventListener("yw:usage", load);
    return () => window.removeEventListener("yw:usage", load);
  }, []);
  if (!u) return null;
  const pctUsed = Math.min(100, (u.credits.used / Math.max(1, u.credits.limit)) * 100);
  return (
    <Link href="/app/account" className="flex items-center gap-2 text-xs" title="AI memo credits this month">
      <span className="hidden text-slate-300 lg:inline">{u.plan.name}</span>
      <span className="hidden h-2 w-20 overflow-hidden rounded-full bg-white/20 sm:block">
        <span className="block h-full rounded-full" style={{ width: `${pctUsed}%`, background: "var(--accent)" }} />
      </span>
      <span className="font-semibold">{u.credits.used}/{u.credits.limit} memos</span>
    </Link>
  );
}
