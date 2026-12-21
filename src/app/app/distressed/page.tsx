"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Section } from "@/components/ui";
import type { DistressedDeal } from "@/lib/distressed";
import { leadHeadline, leadStatus, buyBoxLines, type SavedSearch, type LeadStatus } from "@/lib/grok";
import { compactUsd, usd } from "@/lib/format";
import { shareToGrok, openGrokBot } from "@/lib/sendToGrok";

type S = SavedSearch & { prompt: string };
const STATUS_STYLE: Record<LeadStatus, string> = {
  "Pre-foreclosure": "bg-amber-400 text-slate-900",
  "Auction scheduled": "bg-rose-600 text-white",
  Sold: "bg-slate-600 text-white",
  Foreclosure: "bg-rose-100 text-rose-800",
  "Maturing loan": "bg-sky-600 text-white",
};
const ORIGIN: Record<string, string> = {
  sample: "EXAMPLE — not a real case",
  "grok-bot": "From your Grok Bot",
  "ai-search": "Found by AI search — confirm on court site",
  webhook: "From Wren feed",
  upload: "You uploaded",
  edgar: "SEC EDGAR CMBS (ABS-EE)",
  hud: "HUD Active Insured Multifamily",
  freddie: "Freddie Mac MSIA",
  fannie: "Fannie Mae DUS Disclose",
};
const fmtDate = (iso?: string) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");

function Big({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div><div className="truncate text-xl font-extrabold" style={{ color: "var(--brand)" }}>{value}</div></div>;
}

function LeadCard({ d, isNew, onRemove }: { d: DistressedDeal; isNew: boolean; onRemove: () => void }) {
  const st = leadStatus(d);
  return (
    <div className="card p-4" data-testid="lead-card">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-lg px-3 py-1 text-sm font-extrabold ${STATUS_STYLE[st]}`}>{st}</span>
        {isNew && <span className="rounded-lg bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">NEW</span>}
        {d.origin === "sample" && <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">EXAMPLE</span>}
      </div>
      <p className="mt-2 text-base font-bold leading-snug text-slate-900">{leadHeadline(d)}</p>
      <p className="truncate text-sm text-slate-500">{d.propertyName}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Big label={d.caseType === "maturing-loan" ? "Balance" : "Owed"} value={d.amountOwed ? compactUsd(d.amountOwed) : "—"} />
        <Big label="Est. value" value={d.estValue ? compactUsd(d.estValue) : "—"} />
        <Big
          label={d.caseType === "maturing-loan" ? "Matures" : "Auction"}
          value={(d.caseType === "maturing-loan" ? d.maturityDate : d.auctionDate)
            ? fmtDate(d.caseType === "maturing-loan" ? d.maturityDate : d.auctionDate).replace(/, \d{4}$/, "")
            : "—"}
        />
      </div>
      <Link className="btn-accent mt-3 w-full !min-h-12 !text-base" href={`/app?distressed=${d.id}`}>Underwrite this deal →</Link>
      <details className="mt-2 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-slate-500">More details</summary>
        <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-sm text-slate-700">
          <dt className="text-slate-500">Address</dt><dd>{d.address}{d.state ? ` (${d.state})` : ""}</dd>
          <dt className="text-slate-500">{d.caseType === "maturing-loan" ? "Loan ID" : "Case #"}</dt><dd className="font-mono">{d.caseNumber}</dd>
          <dt className="text-slate-500">Type</dt><dd>{d.caseType === "maturing-loan" ? "Maturing mortgage" : d.caseType === "pre-foreclosure" ? "Lis pendens (pre-foreclosure)" : d.caseType === "REO" ? "Bank-owned (REO)" : "Foreclosure / judgment"}</dd>
          {d.maturityDate && <><dt className="text-slate-500">Maturity</dt><dd>{fmtDate(d.maturityDate)}</dd></>}
          <dt className="text-slate-500">{d.caseType === "maturing-loan" ? "Originated" : "Filed"}</dt><dd>{fmtDate(d.filingDate)}</dd>
          {d.auctionDate && <><dt className="text-slate-500">Auction</dt><dd>{fmtDate(d.auctionDate)}</dd></>}
          {d.ownerName && <><dt className="text-slate-500">Owner</dt><dd>{d.ownerName}{d.ownerMailingAddress ? <span className="block text-slate-500">Mail: {d.ownerMailingAddress}</span> : null}</dd></>}
          <dt className="text-slate-500">Lender</dt><dd>{d.lender || "—"}</dd>
          {d.interestRate && <><dt className="text-slate-500">Rate</dt><dd>{d.interestRate.toFixed(2)}%</dd></>}
          {d.dscr && <><dt className="text-slate-500">DSCR</dt><dd>{d.dscr.toFixed(2)}x</dd></>}
          {d.occupancyPct && <><dt className="text-slate-500">Occupancy</dt><dd>{d.occupancyPct.toFixed(1)}%</dd></>}
          <dt className="text-slate-500">Units</dt><dd>{d.units || "—"}{d.units && d.amountOwed ? ` · ${usd(d.amountOwed / d.units)}/unit` : ""}</dd>
          <dt className="text-slate-500">Source</dt><dd>{d.loanSource || ORIGIN[d.origin] || d.origin}</dd>
        </dl>
        <div className="mt-2 flex items-center gap-4">
          {d.sourceUrl && <a className="font-semibold text-sky-700 underline" href={d.sourceUrl} target="_blank" rel="noreferrer">Open public record</a>}
          <button className="text-slate-400 hover:text-rose-600" onClick={onRemove}>Remove</button>
        </div>
      </details>
    </div>
  );
}

const EMPTY = { name: "", locations: "", unitsMin: "5", unitsMax: "", priceMin: "", priceMax: "", yearMin: "", yearMax: "", leadKind: "both", frequency: "manual", autoAlerts: false };

function Big2({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-base font-bold text-slate-800">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>;
}

function NewSearch({ allowed, onSaved }: { allowed: boolean; onSaved: (s: S, notice?: string) => void }) {
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setErr("");
    const r = await fetch("/api/searches", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json();
    if (!r.ok) return setErr(j.error);
    setF(EMPTY);
    onSaved(j.search, j.notice);
  };
  return (
    <div className="card space-y-4 p-5" data-testid="new-search">
      <h2 className="text-xl font-bold" style={{ color: "var(--brand)" }}>New search</h2>
      <Big2 label="Counties or cities" hint="Separate with commas. Example: Sarasota County, Manatee County, Tampa">
        <textarea className="input-lg !py-3" rows={2} value={f.locations} onChange={set("locations")} placeholder="Sarasota County, Manatee County" />
      </Big2>
      <div className="grid grid-cols-2 gap-3">
        <Big2 label="Units — min"><input className="input-lg" inputMode="numeric" value={f.unitsMin} onChange={set("unitsMin")} placeholder="5" /></Big2>
        <Big2 label="Units — max"><input className="input-lg" inputMode="numeric" value={f.unitsMax} onChange={set("unitsMax")} placeholder="any" /></Big2>
        <Big2 label="Price — min"><input className="input-lg" inputMode="numeric" value={f.priceMin} onChange={set("priceMin")} placeholder="$ any" /></Big2>
        <Big2 label="Price — max"><input className="input-lg" inputMode="numeric" value={f.priceMax} onChange={set("priceMax")} placeholder="$ any" /></Big2>
        <Big2 label="Built after"><input className="input-lg" inputMode="numeric" value={f.yearMin} onChange={set("yearMin")} placeholder="any" /></Big2>
        <Big2 label="Built before"><input className="input-lg" inputMode="numeric" value={f.yearMax} onChange={set("yearMax")} placeholder="any" /></Big2>
      </div>
      <Big2 label="Lead types">
        <select className="input-lg" value={f.leadKind} onChange={set("leadKind")}>
          <option value="all">All (distressed + maturing mortgages)</option>
          <option value="maturing-loan">Maturing mortgages only</option>
          <option value="both">Distressed only (pre-foreclosure + foreclosure)</option>
          <option value="pre-foreclosure">Pre-foreclosure (lis pendens)</option>
          <option value="foreclosure">Foreclosure auction</option>
        </select>
      </Big2>
      <Big2 label="How often should Grok Bot look?">
        <select className="input-lg" value={f.frequency} onChange={set("frequency")}>
          <option value="manual">Only when I tap Refresh</option>
          <option value="weekly">Once a week</option>
        </select>
      </Big2>
      <AutoAlertToggle allowed={allowed} on={f.autoAlerts} onChange={(v) => setF({ ...f, autoAlerts: v })} />
      <Big2 label="Name (optional)"><input className="input-lg" value={f.name} onChange={set("name")} placeholder="My Gulf Coast box" /></Big2>
      {err && <p className="font-semibold text-rose-700">{err}</p>}
      <button className="btn-accent w-full !min-h-14 !text-lg" onClick={save} data-testid="save-search">Save search</button>
    </div>
  );
}

function AutoAlertToggle({ allowed, on, onChange }: { allowed: boolean; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${allowed ? "border-slate-200" : "border-dashed border-slate-300 bg-slate-50"}`} data-testid="auto-alerts">
      <div>
        <div className="text-base font-bold text-slate-800">🔔 Auto-alerts {!allowed && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[11px]">🔒 Pro</span>}</div>
        <div className="text-xs text-slate-500">Tell me when new filings show up in court and public records.</div>
        {!allowed && <Link href="/app/account?plan=pro" className="text-sm font-semibold text-sky-700 underline">Upgrade to Pro</Link>}
      </div>
      <button role="switch" aria-checked={on} disabled={!allowed} onClick={() => onChange(!on)} className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-40 ${on ? "bg-emerald-500" : "bg-slate-300"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${on ? "left-7" : "left-1"}`} />
      </button>
    </div>
  );
}

function SearchCard({ s, allowed, onChanged, onRun }: { s: S; allowed: boolean; onChanged: () => void; onRun: (s: S) => Promise<void> }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const r = await shareToGrok(s.prompt);
    setMsg(r === "shared" ? "Sent. Grok Bot will post results here." : r === "copied" ? "Copied! Open Grok Bot and paste it." : "Couldn't copy — open details to copy by hand.");
    if (r === "copied") openGrokBot();
  };
  const toggle = async (v: boolean) => {
    await fetch("/api/searches", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...s, autoAlerts: v }) });
    onChanged();
  };
  return (
    <div className="card space-y-3 p-4" data-testid="search-card">
      <div className="flex items-start justify-between gap-2">
        <div><div className="text-lg font-bold" style={{ color: "var(--brand)" }}>{s.name}</div><div className="text-sm text-slate-500">{s.locations.join(" · ")}</div></div>
        <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">{s.frequency === "weekly" ? "Weekly" : "On tap"}</span>
      </div>
      <button className="btn-primary w-full !min-h-12 !text-base" onClick={send}>🤖 Send to Grok Bot</button>
      <button className="btn-ghost w-full !min-h-12 !text-base" disabled={busy} onClick={async () => { setBusy(true); await onRun(s); setBusy(false); }}>{busy ? "Searching… (up to a minute)" : "🔎 Search now in app"}</button>
      {msg && <p className="text-sm font-semibold text-emerald-700">{msg}</p>}
      <AutoAlertToggle allowed={allowed} on={!!s.autoAlerts} onChange={toggle} />
      <details className="text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-slate-500">Buy box & message</summary>
        <ul className="list-disc pl-5 text-slate-700">{buyBoxLines(s).map((l) => <li key={l}>{l}</li>)}</ul>
        {s.lastRunAt && <p className="mt-2 text-xs text-slate-500">Last search {new Date(s.lastRunAt).toLocaleString()}: {s.lastRunNote}</p>}
        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-[11px]">{s.prompt}</pre>
        <button className="mt-2 text-rose-600" onClick={async () => { if (confirm("Delete this search?")) { await fetch(`/api/searches/${s.id}`, { method: "DELETE" }); onChanged(); } }}>Delete search</button>
      </details>
    </div>
  );
}

function Distressed() {
  const sp = useSearchParams();
  const [deals, setDeals] = useState<DistressedDeal[]>([]);
  const [searches, setSearches] = useState<S[]>([]);
  const [allowed, setAllowed] = useState(false);
  const [aiSearch, setAiSearch] = useState(false);
  const [grok, setGrok] = useState<boolean | null>(null);
  const [tab, setTab] = useState<"leads" | "searches" | "new">(sp.get("new") ? "new" : "leads");
  const [filter, setFilter] = useState("all");
  const [region, setRegion] = useState<"ALL" | "FL">("ALL");
  const [windowFilter, setWindowFilter] = useState<"all" | "12" | "18" | "24" | "maturing" | "distressed">("all");
  const [banner, setBanner] = useState("");
  const [newIds, setNewIds] = useState<string[]>([]);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const loadLeads = (st = region, wf = windowFilter) => {
    const q = new URLSearchParams();
    if (st !== "ALL") q.set("state", st);
    if (wf === "12" || wf === "18" || wf === "24") { q.set("months", wf); q.set("type", "maturing-loan"); }
    else if (wf === "maturing") q.set("type", "maturing-loan");
    else if (wf === "distressed") q.set("type", "distressed");
    return fetch(`/api/distressed${q.toString() ? `?${q}` : ""}`).then((r) => r.json()).then((j) => setDeals(j.deals ?? []));
  };
  const loadSearches = () => fetch("/api/searches").then((r) => r.json()).then((j) => { setSearches(j.searches ?? []); setAllowed(!!j.autoAlertsAllowed); setAiSearch(!!j.aiSearch); return j.searches as S[]; });
  useEffect(() => {
    loadLeads(region, windowFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, windowFilter]);
  useEffect(() => {
    loadSearches();
    fetch("/api/grok").then((r) => r.json()).then((j) => setGrok(!!j.connected)).catch(() => setGrok(false));
    fetch("/api/distressed/seen", { method: "POST" }).then((r) => r.json()).then((j) => {
      const n = Math.max(j.unreadMatches ?? 0, j.newLeads ?? 0);
      setNewIds(j.newIds ?? []);
      if (j.previousVisit && n > 0) setBanner(`${n} new lead${n > 1 ? "s" : ""} match your buy box since your last visit`);
      fetch("/api/notifications", { method: "POST" }).then(() => window.dispatchEvent(new Event("yw:notes")));
    });
    if (!sessionStorage.getItem("yw.refresh.asked")) setAsk(true);
  }, []);

  const runOne = async (s: S) => {
    const j = await (await fetch(`/api/searches/${s.id}/run`, { method: "POST" })).json();
    setMsg(j.notice ?? j.error ?? "");
    await Promise.all([loadLeads(), loadSearches()]);
    window.dispatchEvent(new Event("yw:notes"));
    return j;
  };
  const refresh = async () => {
    sessionStorage.setItem("yw.refresh.asked", "1");
    setAsk(false);
    if (!searches.length) { setTab("new"); setMsg("Make your first search, then tap Refresh."); return; }
    setBusy(true);
    let added = 0;
    for (const s of searches) added += (await runOne(s)).added ?? 0;
    setBusy(false);
    setTab("leads");
    setBanner(added ? `${added} new lead${added > 1 ? "s" : ""} found` : "No new leads right now");
  };

  const shown = useMemo(() => deals.filter((d) => filter === "all" || d.searchId === filter), [deals, filter]);
  const TabBtn = ({ k, label }: { k: typeof tab; label: string }) => (
    <button onClick={() => setTab(k)} className={`min-h-12 flex-1 rounded-xl text-base font-bold ${tab === k ? "text-white" : "bg-white text-slate-700 border border-slate-200"}`} style={tab === k ? { background: "var(--brand)" } : undefined}>{label}</button>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>Distressed deals</h1>
        <Link href="/app/grok" className={`rounded-full px-3 py-2 text-sm font-bold ${grok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{grok ? "🤖 Grok Bot connected" : "🤖 Connect Grok Bot"}</Link>
      </div>

      {banner && <div className="flex items-center justify-between gap-2 rounded-2xl p-4 text-base font-bold text-white" style={{ background: "var(--brand)" }} data-testid="summary-banner"><span>🔔 {banner}</span><button aria-label="Dismiss" className="text-xl" onClick={() => setBanner("")}>×</button></div>}

      {ask && (
        <div className="card flex flex-col gap-3 border-amber-300 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="refresh-prompt">
          <span className="text-lg font-bold text-slate-800">Check for new leads?</span>
          <div className="flex gap-2">
            <button className="btn-accent !min-h-12 flex-1 !px-6 !text-base" onClick={refresh}>Refresh</button>
            <button className="btn-ghost !min-h-12 flex-1 !text-base" onClick={() => { sessionStorage.setItem("yw.refresh.asked", "1"); setAsk(false); }}>Not now</button>
          </div>
        </div>
      )}
      {busy && <p className="rounded-xl bg-amber-50 p-3 font-semibold text-amber-900">Searching public records… this can take a minute.</p>}
      {msg && !busy && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{msg}</p>}

      <div className="flex gap-2">
        <TabBtn k="leads" label={`Leads (${deals.length})`} />
        <TabBtn k="searches" label={`Searches (${searches.length})`} />
        <TabBtn k="new" label="+ New" />
      </div>

      {tab === "leads" && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <select className="input-lg" value={region} onChange={(e) => setRegion(e.target.value as "ALL" | "FL")} aria-label="Filter by state" data-testid="filter-region">
              <option value="ALL">All US states</option>
              <option value="FL">Florida only (FL)</option>
            </select>
            <select className="input-lg" value={windowFilter} onChange={(e) => setWindowFilter(e.target.value as typeof windowFilter)} aria-label="Filter by loan maturity" data-testid="filter-maturity">
              <option value="all">All lead types</option>
              <option value="12">Maturing within 12 months</option>
              <option value="18">Maturing within 18 months</option>
              <option value="24">Maturing within 24 months</option>
              <option value="maturing">All maturing loans</option>
              <option value="distressed">Foreclosure &amp; pre-foreclosure only</option>
            </select>
          </div>
          {searches.length > 0 && (
            <select className="input-lg" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by search">
              <option value="all">All saved searches</option>
              {searches.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            {shown.map((d) => <LeadCard key={d.id} d={d} isNew={newIds.includes(d.id)} onRemove={async () => { await fetch(`/api/distressed/${d.id}`, { method: "DELETE" }); loadLeads(); }} />)}
          </div>
          {!shown.length && <div className="card p-6 text-center text-slate-600"><p className="text-lg font-bold">No leads yet</p><p className="mt-1">Make a search and send it to Grok Bot.</p><button className="btn-accent mt-3 !min-h-12" onClick={() => setTab("new")}>+ New search</button></div>}
        </>
      )}

      {tab === "searches" && (
        <div className="space-y-3">
          {!aiSearch && <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">“Search now in app” shows EXAMPLE leads in this beta. Real court records come from your Grok Bot.</p>}
          {searches.map((s) => <SearchCard key={s.id} s={s} allowed={allowed} onChanged={loadSearches} onRun={async (x) => { await runOne(x); }} />)}
          {!searches.length && <div className="card p-6 text-center"><p className="text-lg font-bold">No saved searches</p><button className="btn-accent mt-3 !min-h-12" onClick={() => setTab("new")}>+ New search</button></div>}
        </div>
      )}

      {tab === "new" && <NewSearch allowed={allowed} onSaved={(s, notice) => { setSearches([s, ...searches]); setTab("searches"); setMsg(notice || `Saved “${s.name}”. Tap Send to Grok Bot.`); }} />}

      <Section title="Other ways to add leads" preview="upload a file">
        <div className="flex flex-wrap gap-2">
          <label className="btn-primary cursor-pointer">Upload CSV / JSON<input type="file" accept=".csv,.json,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const j = await (await fetch("/api/distressed/upload", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: await f.text() }) })).json(); setMsg(j.error ?? `Added ${j.added}, updated ${j.duplicates}`); loadLeads(); }} /></label>
        </div>
        <p className="mt-3 text-xs text-slate-500">Fields: property_name, address, county, units, case_number, case_type (pre-foreclosure / foreclosure / REO), filing_date, auction_date, lender, amount_owed, est_value, source_url. Templates: <a className="underline" href="/samples/distressed-example.json">JSON</a> · <a className="underline" href="/samples/distressed-example.csv">CSV</a>.</p>
      </Section>
    </div>
  );
}

export default function Page() { return <Suspense><Distressed /></Suspense>; }
