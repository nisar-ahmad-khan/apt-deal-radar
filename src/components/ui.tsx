"use client";
import { ReactNode } from "react";

export function Card({ title, children, right, className = "" }: { title?: ReactNode; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: "var(--brand)" }}>{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function NumField({ label, value, onChange, step, suffix, prefix, hint, min }: { label: string; value: number; onChange: (v: number) => void; step?: number; suffix?: string; prefix?: string; hint?: string; min?: number }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative flex items-center">
        {prefix && <span className="pointer-events-none absolute left-2 text-xs text-slate-400">{prefix}</span>}
        <input
          type="number"
          className={`input ${prefix ? "pl-5" : ""} ${suffix ? "pr-8" : ""}`}
          value={Number.isFinite(value) ? value : ""}
          step={step ?? "any"}
          min={min}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
        />
        {suffix && <span className="pointer-events-none absolute right-2 text-xs text-slate-400">{suffix}</span>}
      </div>
      {hint && <span className="mt-0.5 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

export function TextField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const color = tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : tone === "warn" ? "text-amber-700" : "";
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`text-lg font-bold leading-tight ${color}`} style={!tone ? { color: "var(--brand)" } : undefined}>{value}</div>
      {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "amber" | "rose" | "emerald" | "sky" }) {
  const m = { slate: "bg-slate-100 text-slate-700", amber: "bg-amber-100 text-amber-800", rose: "bg-rose-100 text-rose-800", emerald: "bg-emerald-100 text-emerald-800", sky: "bg-sky-100 text-sky-800" };
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${m[tone]}`}>{children}</span>;
}

export function Assumption() {
  return <Badge tone="amber">editable assumption</Badge>;
}

/** Collapsible details section — closed by default; large tap target. */
export function Section({ title, preview, children, defaultOpen = false, id }: { title: ReactNode; preview?: ReactNode; children: ReactNode; defaultOpen?: boolean; id?: string }) {
  return (
    <details className="section card overflow-hidden" open={defaultOpen} id={id}>
      <summary>
        <span className="font-semibold text-slate-800">{title}</span>
        <span className="flex items-center gap-2 text-sm text-slate-500">
          {preview && <span className="hidden truncate sm:inline">{preview}</span>}
          <span className="chev text-lg" aria-hidden>▾</span>
        </span>
      </summary>
      <div className="border-t border-slate-100 p-4">{children}</div>
    </details>
  );
}

/** Big key-number card. */
export function KeyCard({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const color = tone === "good" ? "#047857" : tone === "bad" ? "#be123c" : tone === "warn" ? "#b45309" : "var(--brand)";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-extrabold leading-tight sm:text-3xl" style={{ color }}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}
