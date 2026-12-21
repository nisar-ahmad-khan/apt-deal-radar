"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { SavedDeal } from "@/lib/db";
import { compactUsd, pct } from "@/lib/format";

const STATUSES = [
  ["lead", "New lead"],
  ["underwriting", "Analyzing"],
  ["offer", "Offer made"],
  ["under-contract", "Under contract"],
  ["passed", "Passed"],
  ["closed", "Closed"],
] as const;
const label = (s: string) => STATUSES.find(([k]) => k === s)?.[1] ?? s;

function Num({ k, v }: { k: string; v: string }) {
  return <div><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k}</div><div className="text-lg font-extrabold" style={{ color: "var(--brand)" }}>{v}</div></div>;
}

export default function MyDeals() {
  const [deals, setDeals] = useState<SavedDeal[] | null>(null);
  const [show, setShow] = useState("all");
  const load = () => fetch("/api/deals").then((r) => r.json()).then((j) => setDeals(j.deals ?? []));
  useEffect(() => { load(); }, []);
  const patch = async (id: string, status: string) => { await fetch(`/api/deals/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) }); load(); };
  const remove = async (d: SavedDeal) => { if (!confirm(`Remove "${d.name}" from My deals?`)) return; await fetch(`/api/deals/${d.id}`, { method: "DELETE" }); load(); };
  const shown = (deals ?? []).filter((d) => show === "all" || d.status === show);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>My deals</h1>
        <p className="text-sm text-slate-600">Deals you saved from Analyze. Change the status as each one moves along.</p>
      </div>
      {deals && deals.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {[["all", "All"] as const, ...STATUSES].map(([k, l]) => {
            const n = k === "all" ? deals.length : deals.filter((d) => d.status === k).length;
            if (k !== "all" && !n) return null;
            return <button key={k} onClick={() => setShow(k)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${show === k ? "text-white" : "border border-slate-200 bg-white text-slate-700"}`} style={show === k ? { background: "var(--brand)" } : undefined}>{l} ({n})</button>;
          })}
        </div>
      )}
      {!deals ? <p className="text-slate-500">Loading…</p> : !deals.length ? (
        <div className="card p-6 text-center text-slate-600">
          <p className="text-lg font-bold">No saved deals yet</p>
          <p className="mt-1">Open a lead, analyze it, and tap <strong>Save deal</strong>.</p>
          <Link className="btn-accent mt-3 !min-h-12" href="/app/distressed">Browse leads</Link>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((d) => {
            const pass = Number.isFinite(d.summary.irrPct) && d.summary.irrPct >= d.input.targets.targetIrrPct;
            return (
              <div key={d.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-slate-900">{d.name}</p>
                    <p className="truncate text-xs text-slate-500">{d.input.address}</p>
                  </div>
                  <span className={`shrink-0 rounded-lg px-2 py-1 text-xs font-extrabold ${pass ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>{pass ? "PASS" : "FAIL"}</span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Num k="Price" v={compactUsd(d.input.purchasePrice)} />
                  <Num k="Max offer" v={d.summary.maxOffer ? compactUsd(d.summary.maxOffer) : "—"} />
                  <Num k="5-yr IRR" v={Number.isFinite(d.summary.irrPct) ? pct(d.summary.irrPct, 1) : "—"} />
                </div>
                <label className="mt-3 block text-xs font-semibold text-slate-500">Status
                  <select className="input mt-1" value={d.status} onChange={(e) => patch(d.id, e.target.value)}>{STATUSES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                </label>
                <div className="mt-3 flex items-center justify-between">
                  <Link className="btn-primary !min-h-11" href={`/app?deal=${d.id}`}>Open</Link>
                  <span className="text-xs text-slate-400">{d.memo ? "memo saved · " : ""}updated {new Date(d.updatedAt).toLocaleDateString()}</span>
                  <button className="text-xs text-slate-400 hover:text-rose-600" onClick={() => remove(d)}>Remove</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {deals && deals.length > 0 && !shown.length && <p className="text-sm text-slate-500">No deals with status “{label(show)}”.</p>}
    </div>
  );
}
