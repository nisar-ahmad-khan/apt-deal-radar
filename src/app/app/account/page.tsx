"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Section, KeyCard, Badge } from "@/components/ui";
import { replayTour } from "@/components/Onboarding";
import { GROK_BOT_LINKS } from "@/config/links";
import type { Plan } from "@/lib/plans";
import { usd } from "@/lib/format";

type Usage = {
  user: { email: string; name?: string };
  plan: Plan; plans: Plan[]; period: string; creditPacks: { credits: number; price: number }[];
  credits: { used: number; limit: number; remaining: number };
  tokens: { prompt: number; completion: number; total: number; costUsd: number };
  events: { id: string; createdAt: string; model: string; totalTokens: number; costUsd: number; live: boolean }[];
  llm: { configured: boolean; baseUrl: string; model: string };
  stripe: { configured: boolean };
};

function Account() {
  const sp = useSearchParams();
  const [u, setU] = useState<Usage | null>(null);
  const [msg, setMsg] = useState(sp.get("checkout") === "success" ? "Payment received — your plan activates when Stripe confirms." : sp.get("checkout") === "cancel" ? "Checkout canceled." : "");
  const load = () => fetch("/api/usage").then((r) => r.json()).then(setU);
  useEffect(() => { load(); }, []);
  const checkout = async (planId: string) => {
    const j = await (await fetch("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) })).json();
    if (j.url) window.location.href = j.url;
    else setMsg(j.message || j.error);
  };
  const demoActivate = async (planId: string) => { await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) }); await load(); window.dispatchEvent(new Event("yw:usage")); setMsg(`Demo: switched to ${planId} (no charge).`); };
  const deleteAccount = async () => {
    if (!confirm("Delete your YieldWren account and all your data? This can't be undone.")) return;
    if (prompt('Type DELETE to confirm') !== "DELETE") return;
    const r = await fetch("/api/account", { method: "DELETE" });
    if (r.ok) window.location.href = "/login?deleted=1"; else setMsg("Couldn't delete — try again.");
  };
  const signOut = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; };
  if (!u) return <p className="text-sm text-slate-500">Loading…</p>;
  const pctUsed = Math.min(100, (u.credits.used / Math.max(1, u.credits.limit)) * 100);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold" style={{ color: "var(--brand)" }}>Plan & settings</h1>
      {msg && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{msg}</p>}
      <div className="grid grid-cols-2 gap-3">
        <KeyCard label="Your plan" value={u.plan.name} sub={u.plan.priceMonthly ? `$${u.plan.priceMonthly}/mo` : "free"} />
        <KeyCard label="AI memos left" value={u.credits.remaining} sub={`${u.credits.used} of ${u.credits.limit} used · ${u.period}`} tone={u.credits.remaining === 0 ? "bad" : undefined} />
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full" style={{ width: `${pctUsed}%`, background: "var(--accent)" }} /></div>

      <Section title="Change plan" preview="Scout $49 · Pro $99 · Team $249">
        <div className="grid gap-3 md:grid-cols-2">
          {u.plans.map((p) => (
            <div key={p.id} className={`rounded-xl border p-4 ${sp.get("plan") === p.id ? "border-amber-400 ring-2 ring-amber-300" : "border-slate-200"}`}>
              <div className="flex items-center justify-between"><h3 className="font-bold">{p.name}</h3>{u.plan.id === p.id && <Badge tone="emerald">current</Badge>}</div>
              <div className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>{p.priceMonthly ? `$${p.priceMonthly}/mo` : "Free"}</div>
              <ul className="mt-2 space-y-1 text-xs text-slate-600">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              {p.priceMonthly > 0 && u.plan.id !== p.id && (
                <div className="mt-3 flex flex-col gap-1">
                  <button className="btn-accent" onClick={() => checkout(p.id)}>Subscribe</button>
                  {!u.stripe.configured && <button className="min-h-11 text-xs text-slate-500 underline" onClick={() => demoActivate(p.id)}>demo: activate without paying</button>}
                </div>
              )}
              {p.priceMonthly === 0 && u.plan.id !== p.id && !u.stripe.configured && <button className="mt-3 min-h-11 text-xs text-slate-500 underline" onClick={() => demoActivate(p.id)}>demo: switch back</button>}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">Credit packs (coming soon): {u.creditPacks.map((c) => `${c.credits} memos $${c.price}`).join(" · ")}</p>
      </Section>

      <Section title="AI usage history" preview={`${u.tokens.total.toLocaleString()} tokens · ${usd(u.tokens.costUsd, 4)}`}>
        {!u.events.length ? <p className="text-sm text-slate-500">No memos this month.</p> : (
          <div className="space-y-1 text-sm">{u.events.map((e) => (
            <div key={e.id} className="flex justify-between border-b border-slate-100 py-2"><span>{new Date(e.createdAt).toLocaleString()} · {e.model}</span><span className="text-slate-500">{e.totalTokens.toLocaleString()} tok · {e.live ? "1 credit" : "free template"}</span></div>
          ))}</div>
        )}
      </Section>

      <Section title="Account & settings" preview={u.user.email}>
        <div className="space-y-3 text-sm">
          <div><div className="text-slate-500">Signed in as</div><div className="font-semibold">{u.user.name} · {u.user.email}</div></div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={replayTour}>Replay welcome tour</button>
            <a className="btn-primary" href="/app/grok">🤖 Connect Grok Bot</a>
            <a className="btn-ghost" href={GROK_BOT_LINKS.ios} target="_blank" rel="noreferrer">Grok Bot · iPhone</a>
            <a className="btn-ghost" href={GROK_BOT_LINKS.android} target="_blank" rel="noreferrer">Grok Bot · Android</a>
            <button className="btn-ghost !text-rose-700" onClick={signOut}>Sign out</button>
          </div>
          <div className="flex gap-4 text-sm"><a className="underline" href="/privacy">Privacy policy</a><a className="underline" href="/terms">Terms</a></div>
          <div className="rounded-xl border border-rose-200 p-3">
            <div className="font-semibold text-rose-800">Delete account</div>
            <p className="text-xs text-slate-500">Permanently deletes your account, deals, searches, leads and alerts. This can&apos;t be undone.</p>
            <button className="btn-ghost mt-2 !border-rose-300 !text-rose-700" data-testid="delete-account" onClick={deleteAccount}>Delete my account</button>
          </div>
          <div className="text-xs text-slate-500">
            AI: {u.llm.configured ? <Badge tone="emerald">on · {u.llm.model}</Badge> : <Badge tone="amber">off — template memos</Badge>} · Payments: {u.stripe.configured ? <Badge tone="emerald">Stripe on</Badge> : <Badge tone="amber">demo mode</Badge>}
          </div>
        </div>
      </Section>
    </div>
  );
}
export default function Page() { return <Suspense><Account /></Suspense>; }
