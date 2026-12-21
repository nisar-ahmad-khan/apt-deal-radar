"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { EyeIcon, EyeOffIcon } from "@/components/Icons";
/* eslint-disable @next/next/no-img-element */

/** Only same-site paths are allowed as the post-sign-in destination. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}
const withNext = (path: string, next: string | null) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

function AuthShell({ title, sub, children, footer }: { title: string; sub: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-gradient-to-b from-sky-50 via-white to-white">
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-10">
        <Link href="/" aria-label={`${BRAND.name} home`}><img src="/logo.png" alt={BRAND.name} width={900} height={366} className="h-auto w-[240px]" /></Link>
        <div className="mt-6 w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
          <h1 className="text-2xl font-extrabold" style={{ color: BRAND.primary }}>{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{sub}</p>
          <div className="mt-5">{children}</div>
        </div>
        <div className="mt-5 text-sm text-slate-600">{footer}</div>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input aria-label="Password" className="input-lg !pr-12" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
        {show ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}

function useAuthSubmit(url: string, payload: () => Record<string, string>) {
  const sp = useSearchParams();
  const next = sp.get("next");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload()) }).catch(() => null);
    const j = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) { setErr(j.error || "Something went wrong. Try again."); setBusy(false); return; }
    window.location.href = safeNext(next);
  };
  return { next, err, busy, submit, deleted: sp.get("deleted") === "1" };
}

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { next, err, busy, submit, deleted } = useAuthSubmit("/api/auth/login", () => ({ email, password }));
  return (
    <AuthShell
      title="Sign in"
      sub="Welcome back. Pick up where you left off."
      footer={<>New to {BRAND.name}? <Link href={withNext("/signup", next)} className="font-semibold text-sky-700 underline">Create an account</Link></>}
    >
      {deleted && <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">Your account was deleted.</p>}
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        <Field label="Email"><input className="input-lg" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus /></Field>
        <Field label="Password"><PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></Field>
        {err && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{err}</p>}
        <button className="btn-accent w-full !min-h-14 !text-lg" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </AuthShell>
  );
}

export function SignupForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { next, err, busy, submit } = useAuthSubmit("/api/auth/register", () => ({ name, email, password }));
  return (
    <AuthShell
      title="Create your account"
      sub="Search maturing apartment loans and analyze deals."
      footer={<>Already have an account? <Link href={withNext("/login", next)} className="font-semibold text-sky-700 underline">Sign in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4" data-testid="signup-form">
        <Field label="Your name"><input className="input-lg" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required autoFocus /></Field>
        <Field label="Email"><input className="input-lg" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
        <Field label="Password" hint="At least 8 characters, with a letter and a number."><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></Field>
        {err && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{err}</p>}
        <button className="btn-accent w-full !min-h-14 !text-lg" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
        <p className="text-center text-xs text-slate-500">By creating an account you agree to the <Link className="underline" href="/terms">Terms</Link> and <Link className="underline" href="/privacy">Privacy Policy</Link>.</p>
      </form>
    </AuthShell>
  );
}
