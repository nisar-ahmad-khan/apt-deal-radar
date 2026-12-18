"use client";
import { useState } from "react";
import { MarketTable, useMarket, fmtPoint, SourceLine } from "@/components/MarketPanel";
import { FL_COUNTIES } from "@/data/florida";
import { useCurrentDeal, zipFromAddress } from "@/lib/useDeal";
import { Section, KeyCard } from "@/components/ui";
import type { DataPoint } from "@/lib/market";

function Key({ p, label }: { p?: DataPoint; label: string }) {
  return <KeyCard label={label} value={p ? fmtPoint(p) : "—"} sub={p ? <SourceLine p={p} /> : undefined} />;
}

export default function MarketPage() {
  const [deal] = useCurrentDeal();
  const [county, setCounty] = useState<string | null>(null);
  const [zip, setZip] = useState<string | null>(null);
  const c = county ?? deal.county;
  const z = zip ?? zipFromAddress(deal.address);
  const { data } = useMarket(c, z);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>Market</h1>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="label">County</span>
          <select className="input" value={c} onChange={(e) => setCounty(e.target.value)}>{FL_COUNTIES.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
        </label>
        <label className="block"><span className="label">ZIP</span><input className="input" inputMode="numeric" value={z} onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} /></label>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Key label="30-yr mortgage" p={data?.rates?.[1]} />
        <Key label="10-yr Treasury" p={data?.rates?.[0]} />
        <Key label="HUD FMR 2BR" p={data?.fmr?.find((p) => p.label === "FMR 2BR")} />
        <Key label="Median rent" p={data?.acs?.[data.acs.length - 1]} />
      </div>
      <Section title="All market data & sources" preview="FMR by bedroom, ACS, rates">
        <MarketTable county={c} zip={z} data={data} subjectRents={deal.unitMix} />
      </Section>
      <Section title="About these sources">
        <p className="text-sm text-slate-600">Free public sources only: HUD USER Fair Market Rents (free HUD_API_TOKEN), Census ACS median gross rent (free CENSUS_API_KEY), FRED rates (live, no key), optional RentCast. Anything without a live key is labeled <strong>sample</strong>.</p>
      </Section>
    </div>
  );
}
