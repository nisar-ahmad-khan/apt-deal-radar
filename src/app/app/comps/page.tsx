"use client";
import { useEffect, useMemo, useState } from "react";
import { Section, KeyCard, Badge } from "@/components/ui";
import type { Comp } from "@/lib/comps";
import { compMetrics, summarizeComps } from "@/lib/comps";
import { analyze } from "@/lib/underwriting";
import { useCurrentDeal } from "@/lib/useDeal";
import { usd, pct, compactUsd } from "@/lib/format";

export default function CompsPage() {
  const [deal] = useCurrentDeal();
  const [comps, setComps] = useState<Comp[]>([]);
  const [msg, setMsg] = useState("");
  const [sinceYear, setSinceYear] = useState(2024);
  const [form, setForm] = useState({ name: "", address: "", city: "", county: "", saleDate: "", price: "", units: "", sf: "", yearBuilt: "", noi: "", capRate: "" });
  const load = () => fetch("/api/comps").then((r) => r.json()).then((j) => setComps(j.comps));
  useEffect(() => { load(); }, []);

  const subject = useMemo(() => { const r = analyze(deal); return { units: deal.unitMix.reduce((a, u) => a + u.count, 0), sf: r.totalSf, noi: r.noi, ppu: r.pricePerUnit }; }, [deal]);
  const metrics = comps.map((c) => compMetrics({ ...c, noi: c.noi ?? NaN, reportedCapPct: c.reportedCapPct ?? NaN, units: c.units ?? NaN, sf: c.sf ?? NaN }, subject.noi / subject.units));
  const s = summarizeComps(metrics, subject);

  const upload = async (file: File) => {
    const csv = await file.text();
    const j = await (await fetch("/api/comps", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv, kind: "auto", sinceYear }) })).json();
    setMsg(j.error ? j.error : `Imported ${j.added} comps (${j.kind === "dor" ? "Florida DOR format" : "CSV"}).`);
    load();
  };
  const post = async (body: unknown) => { await fetch("/api/comps", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); load(); };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>Comps</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KeyCard label="Median $/unit" value={compactUsd(s.medianPricePerUnit)} sub={`yours ${compactUsd(subject.ppu)}`} tone={subject.ppu > s.medianPricePerUnit ? "warn" : "good"} />
        <KeyCard label="Median cap" value={pct(s.medianCapPct, 1)} sub={`${s.count} sales`} />
        <KeyCard label="Median $/sf" value={usd(s.medianPricePerSf)} />
        <KeyCard label="Value by comps" value={compactUsd(s.impliedValueByPpu)} sub={`by cap ${compactUsd(s.impliedValueByCap)}`} />
      </div>
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}

      <Section title={`Sales list (${comps.length})`} preview="price, $/unit, cap">
        <div className="space-y-2">
          {metrics.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-100 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="truncate font-semibold">{c.name || c.address}</div><div className="truncate text-xs text-slate-500">{c.address}{c.city ? `, ${c.city}` : ""} · sold {c.saleDate}</div></div>
                <div className="shrink-0 text-right"><div className="font-bold">{compactUsd(c.price)}</div><div className="text-xs text-slate-500">{Number.isFinite(c.units) ? `${c.units} units` : ""}</div></div>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <span>{usd(c.pricePerUnit)}/unit</span><span>{usd(c.pricePerSf)}/sf</span><span>cap {pct(c.impliedCapPct)} <Badge tone={c.capBasis === "NOI" ? "emerald" : c.capBasis === "reported" ? "sky" : "amber"}>{c.capBasis}</Badge></span>
                {Number.isFinite(c.yearBuilt) && <span>built {c.yearBuilt}</span>}
                {/EXAMPLE/.test(c.source) ? <Badge tone="amber">example</Badge> : <span className="text-slate-400">{c.source}</span>}
              </div>
            </div>
          ))}
          {!comps.length && <p className="text-sm text-slate-500">No comps yet — import some below.</p>}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">&quot;subject NOI/unit&quot; = comp had no NOI or cap; estimated from your deal&apos;s NOI per unit. Indicative only.</p>
      </Section>

      <Section title="Import comps" preview="CSV or Florida DOR file">
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="btn-primary cursor-pointer">Upload CSV<input type="file" accept=".csv,.txt" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
          <label className="block"><span className="label">DOR: sales since</span><input className="input w-28" type="number" value={sinceYear} onChange={(e) => setSinceYear(Number(e.target.value))} /></label>
          <button className="btn-ghost" onClick={() => post({ loadSample: true })}>Load example comps</button>
          <button className="btn-ghost" onClick={async () => { await fetch("/api/comps", { method: "DELETE" }); load(); }}>Clear all</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">CSV columns: name, address, city, county, sale_date, price, units, sf, year_built, noi, cap_rate (<a className="underline" href="/samples/comps-example.csv">template</a>). Florida DOR NAL/SDF files are auto-detected (<a className="underline" href="/samples/fl-dor-nal-example.csv">sample</a>): multifamily use codes 003/008, qualified sales only.</p>
      </Section>

      <Section title="Add a comp by hand">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.keys(form).map((k) => (
            <label key={k} className="block"><span className="label">{k}</span><input className="input" value={(form as Record<string, string>)[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>
          ))}
        </div>
        <button className="btn-primary mt-3" onClick={async () => { await post({ comp: form }); setForm({ ...form, name: "", address: "", price: "" }); }}>Add comp</button>
      </Section>
    </div>
  );
}
