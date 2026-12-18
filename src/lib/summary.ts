import { analyze, maxOffer, DealInput } from "./underwriting";
import type { SavedDeal } from "./db";
export function summarize(input: DealInput): SavedDeal["summary"] {
  const r = analyze(input);
  return { noi: r.noi, capPct: r.goingInCapPct, irrPct: r.irrPct, dscr: r.dscr, maxOffer: maxOffer(input).price };
}
