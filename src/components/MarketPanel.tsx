"use client";
import { useEffect, useState } from "react";
import type { MarketPanel as MP, DataPoint } from "@/lib/market";
import { Badge } from "./ui";
import { usd, pct } from "@/lib/format";

export const fmtPoint = (p: DataPoint) => (p.value === null ? "—" : p.unit === "%" ? pct(p.value) : usd(p.value));

export function SourceLine({ p }: { p: DataPoint }) {
  return (
    <span className="text-[11px] text-slate-500">
      {p.sample && <Badge tone="amber">sample</Badge>} {p.sourceUrl ? <a className="underline" href={p.sourceUrl} target="_blank" rel="noreferrer">{p.source}</a> : p.source}
      <span className="text-slate-400"> · {p.asOf}</span>
    </span>
  );
}

function Row({ p }: { p: DataPoint }) {
  return (
    <div className="border-t border-slate-100 py-2">
      <div className="flex items-baseline justify-between gap-3"><span className="text-sm">{p.label}</span><span className="font-semibold">{fmtPoint(p)}</span></div>
      <SourceLine p={p} />
    </div>
  );
}

export function useMarket(county: string, zip: string, enabled = true) {
  const [data, setData] = useState<MP | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setLoading(true);
    fetch(`/api/market?county=${encodeURIComponent(county)}&zip=${zip}`).then((r) => r.json()).then((d) => live && setData(d)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [county, zip, enabled]);
  return { data, loading };
}

export function SubjectVsFmr({ data, subjectRents }: { data: MP; subjectRents?: { type: string; rent: number }[] }) {
  if (!subjectRents?.length) return null;
  return (
    <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
      <strong>Your rents vs HUD FMR:</strong>{" "}
      {subjectRents.map((u) => {
        const br = (u.type.match(/(\d)\s*BR/i)?.[1] ?? (/studio|eff/i.test(u.type) ? "0" : "")) + "BR";
        const f = data.fmr.find((p) => p.label === `FMR ${br}`)?.value;
        return f ? <span key={u.type} className="mr-3 inline-block">{u.type}: {usd(u.rent)} vs {usd(f)} ({pct((u.rent / f - 1) * 100, 0)})</span> : null;
      })}
    </div>
  );
}

/** All market rows with source + date. Used inside a collapsible section. */
export function MarketTable({ county, zip, data: given, subjectRents, showWarnings = true }: { county: string; zip: string; data?: MP | null; subjectRents?: { type: string; rent: number }[]; showWarnings?: boolean }) {
  const fetched = useMarket(county, zip, given === undefined).data;
  const data = given === undefined ? fetched : given;
  if (!data || !data.rates) return <p className="text-sm text-slate-500">Loading…</p>;
  return (
    <div className="space-y-3">
      <div>{[...data.rates, ...data.fmr, ...data.acs, ...data.rentcast].map((p) => <Row key={p.label} p={p} />)}</div>
      <SubjectVsFmr data={data} subjectRents={subjectRents} />
      {showWarnings && data.warnings.length > 0 && <ul className="list-disc pl-5 text-[11px] text-amber-700">{data.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
    </div>
  );
}
