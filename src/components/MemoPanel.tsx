"use client";
import { useState } from "react";
import type { DealInput } from "@/lib/underwriting";
import type { DistressedDeal } from "@/lib/distressed";
import { Card, Badge } from "./ui";
import { Markdown } from "./Markdown";

export function MemoPanel({ deal, distressed, dealId }: { deal: DealInput; distressed?: DistressedDeal | null; dealId?: string }) {
  const [memo, setMemo] = useState<string>("");
  const [meta, setMeta] = useState<{ live: boolean; notice?: string; tokens: number; model: string } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/memo", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ deal, dealId, distressed: distressed ? { caseNumber: distressed.caseNumber, caseType: distressed.caseType, lender: distressed.lender, amountOwed: distressed.amountOwed, filingDate: distressed.filingDate } : null }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || res.statusText);
      setMemo(j.memo);
      setMeta({ live: j.live, notice: j.notice, tokens: j.usage.totalTokens, model: j.usage.model });
      window.dispatchEvent(new Event("yw:usage"));
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card title="AI analyst" right={<button className="btn-accent" onClick={run} disabled={busy}>{busy ? "Writing…" : memo ? "Regenerate memo" : "Generate deal memo"}</button>}>
      {!memo && !err && <p className="text-sm text-slate-500">Writes a summary, risks, offer strategy and LOI bullet points from the numbers above. Uses 1 AI credit when an LLM key is configured.</p>}
      {err && <p className="text-sm text-rose-700">{err}</p>}
      {meta && (
        <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px]">
          {meta.live ? <Badge tone="emerald">AI · {meta.model}</Badge> : <Badge tone="amber">template memo</Badge>}
          <span className="text-slate-500">{meta.tokens.toLocaleString()} tokens</span>
          {meta.notice && <span className="text-amber-700">{meta.notice}</span>}
        </div>
      )}
      {memo && (
        <>
          <Markdown text={memo} />
          <button className="btn-ghost mt-3" onClick={() => navigator.clipboard?.writeText(memo)}>Copy memo</button>
        </>
      )}
    </Card>
  );
}
