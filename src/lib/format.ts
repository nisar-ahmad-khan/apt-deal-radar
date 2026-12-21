export const usd = (n: number, digits = 0) =>
  Number.isFinite(n) ? n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits, minimumFractionDigits: digits }) : "—";
export const pct = (n: number, digits = 2) => (Number.isFinite(n) ? `${n.toFixed(digits)}%` : "—");
export const x = (n: number, digits = 2) => (Number.isFinite(n) ? `${n.toFixed(digits)}x` : "—");
export const int = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "—");
export const compactUsd = (n: number) =>
  !Number.isFinite(n) ? "—" : Math.abs(n) >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : Math.abs(n) >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : usd(n);
