"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, Badge } from "@/components/ui";
import type { SavedDeal } from "@/lib/db";
import { usd, pct, x } from "@/lib/format";

const STATUSES = ["lead", "underwriting", "offer", "under-contract", "passed", "closed"] as const;

export default function DealsPage() {
  const [deals, setDeals] = useState<SavedDeal[] | null>(null);
  const load = () => fetch("/api/deals").then((r) => r.json()).then((j) => setDeals(j.deals));
  useEffect(() => { load(); }, []);
  const patch = async (id: string, status: string) => { await fetch(`/api/deals/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) }); load(); };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>Deal pipeline</h1>
      <div className="flex flex-wrap gap-2 text-xs">{STATUSES.map((s) => <Badge key={s}>{s}: {deals?.filter((d) => d.status === s).length ?? 0}</Badge>)}</div>
      <Card>
        {!deals ? <p className="text-sm text-slate-500">Loading…</p> : !deals.length ? <p className="text-sm text-slate-500">No saved deals yet. Underwrite a deal and click <strong>Save to pipeline</strong>.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="bg-slate-50">{["Deal", "Units", "Price", "NOI", "Cap", "DSCR", "IRR", "Max offer", "Status", "Updated", ""].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>
                {deals.map((d) => (
                  <tr key={d.id} className="border-t border-slate-100">
                    <td className="td whitespace-normal"><Link className="font-medium text-sky-800 hover:underline" href={`/app?deal=${d.id}`}>{d.name}</Link><div className="text-[11px] text-slate-500">{d.input.address}</div>{d.memo && <Badge tone="emerald">memo</Badge>}</td>
                    <td className="td">{d.input.unitMix.reduce((a, u) => a + u.count, 0)}</td>
                    <td className="td">{usd(d.input.purchasePrice)}</td><td className="td">{usd(d.summary.noi)}</td>
                    <td className="td">{pct(d.summary.capPct)}</td><td className="td">{x(d.summary.dscr)}</td><td className="td">{pct(d.summary.irrPct)}</td>
                    <td className="td">{usd(d.summary.maxOffer)}</td>
                    <td className="td"><select className="input !py-1" value={d.status} onChange={(e) => patch(d.id, e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
                    <td className="td text-xs text-slate-500">{new Date(d.updatedAt).toLocaleDateString()}</td>
                    <td className="td"><button className="text-xs text-slate-400 hover:text-rose-600" onClick={async () => { await fetch(`/api/deals/${d.id}`, { method: "DELETE" }); load(); }}>delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
