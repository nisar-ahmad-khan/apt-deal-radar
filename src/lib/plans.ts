import pricing from "@/pricing.json";

export interface Plan {
  id: string;
  name: string;
  priceMonthly: number;
  priceYearly?: number;
  memosPerMonth: number; // AI deal memo credits per month
  features: string[];
  stripePriceEnv?: string;
}

const FEATURES: Record<string, string[]> = {
  trial: ["Unlimited underwriting & stress tests", "Max-offer solver", "Sample market data", "7-day trial"],
  scout: ["Everything in trial", "Live HUD / FRED / Census data", "Comps import (CSV + FL DOR)", "Wren distressed feed — 1 county"],
  pro: ["Everything in Scout", "Wren distressed feed — all counties", "Auto-alerts: new court filings in your area", "Saved pipeline + LOI drafts"],
  team: ["Everything in Pro", "3 seats", "Shared pipeline"],
};

type PricingPlan = { id: string; name: string; priceMonthly: number; priceYearly?: number; credits: number };

export const PLANS: Plan[] = (pricing.plans as PricingPlan[]).map((p) => ({
  id: p.id,
  name: p.name,
  priceMonthly: p.priceMonthly,
  priceYearly: p.priceYearly,
  memosPerMonth: p.credits,
  features: [`${p.credits} AI deal memos / month`, ...(FEATURES[p.id] ?? [])],
  stripePriceEnv: p.priceMonthly > 0 ? `STRIPE_PRICE_ID${p.id === "pro" ? "" : "_" + p.id.toUpperCase()}` : undefined,
}));

export const CREDIT_PACKS = pricing.creditPacks as { credits: number; price: number }[];
export const DEFAULT_PLAN_ID = PLANS[0].id;

export function getPlan(id: string): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[0];
}

export function currentPeriod(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Provider cost of one memo for margin tracking. $/1M tokens; defaults = xAI grok-4.3 list price (Oct 2026). */
export function estimateCostUsd(promptTokens: number, completionTokens: number): number {
  const inP = Number(process.env.LLM_PRICE_IN_PER_M ?? 1.25);
  const outP = Number(process.env.LLM_PRICE_OUT_PER_M ?? 2.5);
  return (promptTokens * inP + completionTokens * outP) / 1_000_000;
}

/** Plans that include Auto-alerts (server checks saved searches for new court/public-record filings). */
export const AUTO_ALERT_PLANS = ["pro", "team"] as const;
export function canAutoAlert(planId: string | undefined): boolean {
  return (AUTO_ALERT_PLANS as readonly string[]).includes(planId ?? "");
}
