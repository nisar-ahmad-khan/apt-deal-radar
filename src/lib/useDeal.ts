"use client";
import { useEffect, useState } from "react";
import type { DealInput } from "./underwriting";
import { exampleDeal } from "@/data/exampleDeal";

const KEY = "yw.currentDeal.v1";

/** Current working deal, persisted in localStorage so every tab (comps, build cost, market) sees the same subject. */
export function useCurrentDeal(): [DealInput, (d: DealInput) => void, boolean] {
  const [deal, setDeal] = useState<DealInput>(exampleDeal);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const s = localStorage.getItem(KEY);
      if (s) setDeal({ ...exampleDeal(), ...JSON.parse(s) });
    } catch {}
    setReady(true);
  }, []);
  const update = (d: DealInput) => {
    setDeal(d);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {}
  };
  return [deal, update, ready];
}

export function zipFromAddress(addr: string): string {
  const m = addr.match(/\b(\d{5})(?:-\d{4})?\s*$/) || addr.match(/\b(3[2-4]\d{3})\b/);
  return m ? m[1] : "";
}
