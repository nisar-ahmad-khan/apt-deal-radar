"use client";
import { useEffect, useState } from "react";
import { Section, KeyCard } from "@/components/ui";

type Usage = {
  user: { email: string; name?: string };
  period: string;
  credits: { used: number; limit: number; remaining: number };
  events: { id: string; createdAt: string; model: string; live: boolean }[];
  llm: { configured: boolean };
};

export default function Account() {
  const [u, setU] = useState<Usage | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { fetch("/api/usage").then((r) => r.json()).then(setU); }, []);
  const deleteAccount = async () => {
    if (!confirm("Delete your account and all your saved deals? This can't be undone.")) return;
    if (prompt("Type DELETE to confirm") !== "DELETE") return;
    const r = await fetch("/api/account", { method: "DELETE" });
    if (r.ok) window.location.href = "/login?deleted=1"; else setMsg("Couldn't delete — try again.");
  };
  const signOut = async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; };
  if (!u) return <p className="text-sm text-slate-500">Loading…</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>Account</h1>
      {msg && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{msg}</p>}
      <div className="card p-4">
        <div className="text-sm text-slate-500">Signed in as</div>
        <div className="text-lg font-semibold">{u.user.name}</div>
        <div className="text-sm text-slate-600">{u.user.email}</div>
        <button className="btn-ghost mt-3 !text-rose-700" onClick={signOut}>Sign out</button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <KeyCard label="AI memos this month" value={u.llm.configured ? `${u.credits.used} of ${u.credits.limit}` : "—"} sub={u.llm.configured ? u.period : "AI not switched on yet: memos use the built-in template"} />
        <KeyCard label="Memos written" value={u.events.length} sub={u.period} />
      </div>
      <Section title="Memo history" preview={`${u.events.length} this month`}>
        {!u.events.length ? <p className="text-sm text-slate-500">No memos this month.</p> : (
          <div className="space-y-1 text-sm">{u.events.map((e) => (
            <div key={e.id} className="flex justify-between border-b border-slate-100 py-2"><span>{new Date(e.createdAt).toLocaleString()}</span><span className="text-slate-500">{e.live ? "AI memo" : "template memo"}</span></div>
          ))}</div>
        )}
      </Section>
      <div className="rounded-xl border border-rose-200 bg-white p-4">
        <div className="font-semibold text-rose-800">Delete account</div>
        <p className="text-xs text-slate-500">Permanently deletes your account and saved deals. This can&apos;t be undone.</p>
        <button className="btn-ghost mt-2 !border-rose-300 !text-rose-700" data-testid="delete-account" onClick={deleteAccount}>Delete my account</button>
      </div>
    </div>
  );
}
