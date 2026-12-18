"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { grokBotUrl } from "@/config/links";
/* eslint-disable @next/next/no-img-element */

type Step = { icon: string; title: string; line: string; cta?: "grok" };
const STEPS: Step[] = [
  { icon: "👋", title: `Welcome to ${BRAND.name}`, line: "Apartment deals, underwritten in minutes." },
  { icon: "🔎", title: "Find distressed deals", line: "Pre-foreclosures and auctions, straight from court records." },
  { icon: "⚡", title: "Underwrite in minutes", line: "Enter price and rent. Get your max offer." },
  { icon: "🤝", title: "Connect with Grok Bot", line: "It searches court records for you and sends leads here.", cta: "grok" },
  { icon: "🚀", title: "Let's go", line: "Start with a sample deal." },
];

export const replayTour = () => window.dispatchEvent(new Event("yw:tour"));

export function Onboarding() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [grok, setGrok] = useState("");

  useEffect(() => {
    setGrok(grokBotUrl(navigator.userAgent));
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then((me) => {
      if (me && !me.onboarded && !sessionStorage.getItem("yw.tour.dismissed")) { setI(0); setOpen(true); }
    }).catch(() => {});
    const replay = () => { setI(0); setOpen(true); };
    window.addEventListener("yw:tour", replay);
    return () => window.removeEventListener("yw:tour", replay);
  }, []);

  const finish = (goExample: boolean) => {
    setOpen(false);
    sessionStorage.setItem("yw.tour.dismissed", "1");
    fetch("/api/onboarding", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ done: true }) }).catch(() => {});
    if (goExample) router.push("/app?example=1");
  };

  if (!open) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div role="dialog" aria-modal="true" aria-label="Welcome tour" className="fixed inset-0 z-50 flex flex-col text-white" style={{ background: BRAND.primary }}>
      <div className="flex justify-end p-4">
        <button className="min-h-11 rounded-full px-4 text-sm font-semibold text-slate-300 hover:text-white" onClick={() => finish(false)}>Skip</button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        {i === 0 ? <img src="/icon-192.png" alt="" width={112} height={112} className="mb-8 rounded-3xl shadow-2xl" /> : <div className="mb-8 text-7xl" aria-hidden>{s.icon}</div>}
        <h2 className="text-3xl font-extrabold leading-tight sm:text-4xl">{s.title}</h2>
        <p className="mt-3 max-w-xs text-lg text-slate-300">{s.line}</p>
        {s.cta === "grok" && (
          <a href={grok} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex min-h-14 items-center justify-center rounded-2xl px-8 text-lg font-bold text-slate-900 shadow-lg" style={{ background: BRAND.accent }}>
            Get Grok Bot ↗
          </a>
        )}
        {s.cta === "grok" && (
          <a href="/app/grok" className="mt-4 text-base font-semibold text-white underline">Already have it? Connect it →</a>
        )}
      </div>
      <div className="flex flex-col items-center gap-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="flex gap-2" aria-label={`Step ${i + 1} of ${STEPS.length}`}>
          {STEPS.map((_, j) => (
            <button key={j} aria-label={`Go to step ${j + 1}`} onClick={() => setI(j)} className="h-2.5 rounded-full transition-all" style={{ width: j === i ? 28 : 10, background: j === i ? BRAND.accent : "rgba(255,255,255,0.35)" }} />
          ))}
        </div>
        <button
          aria-label={last ? "Start" : "Next"}
          onClick={() => (last ? finish(true) : setI(i + 1))}
          className="flex h-20 w-20 items-center justify-center rounded-full text-4xl font-bold text-slate-900 shadow-2xl transition active:scale-95"
          style={{ background: BRAND.accent }}
        >
          {last ? "✓" : "→"}
        </button>
      </div>
    </div>
  );
}
