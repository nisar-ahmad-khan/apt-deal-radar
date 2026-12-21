"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon } from "@/components/Icons";

/** The homepage search box: builds the same URL the Leads page reads its filters from. */
export function HeroSearch({ states }: { states: [string, number][] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [state, setState] = useState("ALL");
  const [months, setMonths] = useState("24");
  const [units, setUnits] = useState("");
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (state !== "ALL") p.set("state", state);
    if (months !== "24") p.set("months", months);
    if (units) p.set("unitsMin", units);
    router.push(`/app/distressed${p.toString() ? `?${p}` : ""}`);
  };
  return (
    <form onSubmit={go} className="rounded-2xl bg-white p-3 shadow-2xl shadow-sky-900/20 ring-1 ring-slate-200 sm:p-4" data-testid="hero-search">
      <div className="grid gap-2 md:grid-cols-[1.5fr_1fr_1.1fr_1fr_auto]">
        <label className="relative block">
          <span className="sr-only">City, property or owner</span>
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input-lg !pl-11 !text-base" value={q} onChange={(e) => setQ(e.target.value)} placeholder="City, property or owner" />
        </label>
        <label className="block">
          <span className="sr-only">State</span>
          <select className="input-lg !text-base" value={state} onChange={(e) => setState(e.target.value)}>
            <option value="ALL">All states</option>
            {states.map(([s, n]) => <option key={s} value={s}>{s} · {n} leads</option>)}
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Loan matures within</span>
          <select className="input-lg !text-base" value={months} onChange={(e) => setMonths(e.target.value)}>
            <option value="6">Due ≤ 6 months</option>
            <option value="12">Due ≤ 12 months</option>
            <option value="24">Due ≤ 24 months</option>
            <option value="any">Any due date</option>
          </select>
        </label>
        <label className="block">
          <span className="sr-only">Minimum units</span>
          <select className="input-lg !text-base" value={units} onChange={(e) => setUnits(e.target.value)}>
            <option value="">Any size</option>
            <option value="20">20+ units</option>
            <option value="50">50+ units</option>
            <option value="100">100+ units</option>
            <option value="200">200+ units</option>
          </select>
        </label>
        <button type="submit" className="btn-accent !min-h-14 !rounded-xl !px-7 !text-base">Search leads</button>
      </div>
    </form>
  );
}
