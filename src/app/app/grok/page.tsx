"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { GROK_BOT_LINKS } from "@/config/links";
import { copyText, openGrokBot } from "@/lib/sendToGrok";

type G = { connected: boolean; connectedAt: string | null; lastSeenAt: string | null; webhookUrl: string; temporaryUrl: boolean; setupPrompt: string };

function Step({ n, title, children, done }: { n: number; title: string; children: React.ReactNode; done?: boolean }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-extrabold" style={{ background: done ? "#10b981" : "var(--accent)", color: done ? "white" : "#0F2A44" }}>{done ? "✓" : n}</span>
        <h2 className="text-xl font-bold" style={{ color: "var(--brand)" }}>{title}</h2>
      </div>
      <div className="mt-3 space-y-3 text-base text-slate-700">{children}</div>
    </div>
  );
}

export default function ConnectGrok() {
  const [g, setG] = useState<G | null>(null);
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(false);
  const load = () => fetch("/api/grok").then((r) => r.json()).then(setG);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);
  const copy = async () => { if (g && (await copyText(g.setupPrompt))) { setCopied(true); setTimeout(() => setCopied(false), 4000); } };
  const rotate = async () => { if (!confirm("Make a new private key? Your old setup message will stop working.")) return; setG(await (await fetch("/api/grok", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "rotate" }) })).json()); };
  if (!g) return <p className="text-slate-500">Loading…</p>;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-extrabold" style={{ color: "var(--brand)" }}>Connect Grok Bot</h1>
      <div className={`rounded-2xl p-4 text-lg font-bold ${g.connected ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`} data-testid="grok-status">
        {g.connected ? `✅ Connected${g.lastSeenAt ? ` · last heard ${new Date(g.lastSeenAt).toLocaleString()}` : ""}` : "⏳ Not connected yet"}
      </div>

      <Step n={1} title="Get Grok Bot" done={g.connected}>
        <p>Download it. It becomes your AI teammate.</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn-primary !min-h-12 !text-base" href={GROK_BOT_LINKS.ios} target="_blank" rel="noreferrer">iPhone</a>
          <a className="btn-primary !min-h-12 !text-base" href={GROK_BOT_LINKS.android} target="_blank" rel="noreferrer">Android</a>
          <a className="btn-ghost !min-h-12 !text-base" href={GROK_BOT_LINKS.desktop} target="_blank" rel="noreferrer">Computer</a>
        </div>
      </Step>

      <Step n={2} title="Copy your setup message" done={g.connected}>
        <p>It has your private link. Don&apos;t share it.</p>
        <button className="btn-accent w-full !min-h-14 !text-lg" onClick={copy} data-testid="copy-setup">{copied ? "✓ Copied!" : "📋 Copy setup message"}</button>
        <button className="text-sm text-slate-500 underline" onClick={() => setShow(!show)}>{show ? "Hide message" : "See the message"}</button>
        {show && <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs">{g.setupPrompt}</pre>}
      </Step>

      <Step n={3} title="Paste it into Grok Bot" done={g.connected}>
        <p>Open Grok Bot, paste, and send. It will say hi back here.</p>
        <button className="btn-primary w-full !min-h-14 !text-lg" onClick={openGrokBot}>Open Grok Bot →</button>
      </Step>

      <Step n={4} title="You're set" done={g.connected}>
        <p>{g.connected ? "Grok Bot is connected. Make a search and tap Send to Grok Bot." : "This turns green when Grok Bot checks in."}</p>
        <Link className="btn-accent w-full !min-h-14 !text-lg" href="/app/distressed?new=1">Make a search →</Link>
      </Step>

      <details className="card p-4 text-sm text-slate-600">
        <summary className="min-h-11 cursor-pointer font-semibold">Details</summary>
        <div className="mt-2 space-y-2">
          <p>Grok Bot only searches when you ask it (or once a week if you pick that on a search). Nothing runs in the background without you.</p>
          <p>Your private link: <code className="break-all text-xs">{g.webhookUrl}</code></p>
          {g.temporaryUrl && <p className="rounded bg-amber-50 p-2 text-amber-800">Beta note: this test link changes about every hour. Once the app has its permanent web address, copy the setup message again.</p>}
          <button className="btn-ghost" onClick={rotate}>Make a new private key</button>
        </div>
      </details>
    </div>
  );
}
