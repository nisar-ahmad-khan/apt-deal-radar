"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
/* eslint-disable @next/next/no-img-element */

export function LoginForm() {
  const sp = useSearchParams();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const next = sp.get("next");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, name, email }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(j.error || "Sign-in failed"); setBusy(false); return; }
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  };
  return (
    <div className="flex min-h-[100dvh] flex-col bg-gradient-to-b from-sky-50 via-white to-white">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10">
        <Link href="/" aria-label={BRAND.name}><img src="/logo.png" alt={BRAND.name} width={900} height={366} className="h-auto w-[260px]" /></Link>
        <h1 className="sr-only">Sign in to {BRAND.name}</h1>
        <p className="mt-3 text-center text-slate-500">Private beta · invite only</p>
        <form onSubmit={submit} className="mt-6 ring-1 ring-slate-200 w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl">
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-slate-700">Invite code</span>
            <input className="input-lg uppercase tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX" autoComplete="off" autoCapitalize="characters" required />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-slate-700">Your name</span>
            <input className="input-lg" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-slate-700">Email</span>
            <input className="input-lg" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          {err && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{err}</p>}
          <button className="btn-accent w-full !min-h-14 !text-lg" disabled={busy}>{busy ? "Signing in…" : "Enter"}</button>
          <p className="text-center text-xs text-slate-500">Your deals are private to your email.</p>
        </form>
        <Link href="/" className="mt-6 text-sm text-slate-500 underline">What is {BRAND.name}?</Link>
      </div>
    </div>
  );
}
