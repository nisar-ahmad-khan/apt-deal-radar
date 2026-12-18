import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { parseCsv, parseCsvObjects, num, toCsv } from "./csv";
import { parseCompsCsv, parseFloridaDorCsv, compMetrics, summarizeComps, detectCsvKind } from "./comps";
import { estimateConstruction, CONSTRUCTION_DEFAULTS, suggestedDepreciationPct } from "./construction";
import { parseDistressedFeed, normalizeCaseType, safeEqual } from "./distressed";
import { templateMemo, buildMessages, memoFacts } from "./memo";
import { analyze, maxOffer, stressTests } from "./underwriting";
import { exampleDeal } from "@/data/exampleDeal";
import { findCounty } from "@/data/florida";

const sample = (f: string) => fs.readFileSync(path.join(__dirname, "../../public/samples", f), "utf8");

describe("csv", () => {
  it("handles quotes, commas and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"']]);
  });
  it("detects pipe delimiter and normalizes headers", () => {
    expect(parseCsvObjects("Sale Price|Units\n100|2")).toEqual([{ sale_price: "100", units: "2" }]);
  });
  it("num strips $ , %", () => {
    expect(num("$1,250,000")).toBe(1250000);
    expect(num("5.5%")).toBe(5.5);
    expect(Number.isNaN(num(""))).toBe(true);
  });
  it("toCsv round-trips", () => {
    const rows = [{ a: "x,1", b: 2 }];
    expect(parseCsvObjects(toCsv(rows))).toEqual([{ a: "x,1", b: "2" }]);
  });
});

describe("comps", () => {
  it("parses the bundled example and computes metrics", () => {
    const comps = parseCompsCsv(sample("comps-example.csv"));
    expect(comps).toHaveLength(6);
    const m = comps.map((c) => compMetrics(c, 8000));
    const first = m[0];
    expect(first.pricePerUnit).toBeCloseTo(4150000 / 28, 6);
    expect(first.pricePerSf).toBeCloseTo(4150000 / 22400, 6);
    expect(first.capBasis).toBe("NOI");
    expect(first.impliedCapPct).toBeCloseTo((232000 / 4150000) * 100, 6);
    expect(m[1].capBasis).toBe("reported");
    expect(m[5].capBasis).toBe("subject NOI/unit");
    const s = summarizeComps(m, { units: 24, sf: 19500, noi: 198000 });
    expect(s.count).toBe(6);
    expect(s.impliedValueByPpu).toBeCloseTo(s.medianPricePerUnit * 24, 6);
    expect(s.impliedValueByCap).toBeCloseTo(198000 / (s.medianCapPct / 100), 6);
  });
  it("loads Florida DOR NAL-style files: multifamily only, qualified sales, both sale slots", () => {
    const txt = sample("fl-dor-nal-example.csv");
    expect(detectCsvKind(txt)).toBe("dor");
    const comps = parseFloridaDorCsv(txt, { sinceYear: 2024 });
    // parcel 004 is single-family (001) → excluded; 005 has QUAL_CD 11 → excluded; old 2016 sale excluded by sinceYear
    expect(comps.map((c) => c.address)).toEqual(["100 EXAMPLE ST", "200 EXAMPLE AVE", "300 EXAMPLE CT"]);
    expect(comps[0].county).toBe("Sarasota");
    expect(comps[0].units).toBe(30);
    expect(comps[0].saleDate).toBe("2025-06");
    expect(parseFloridaDorCsv(txt, { qualifiedOnly: false, sinceYear: 2024 })).toHaveLength(4);
    expect(parseFloridaDorCsv(txt)).toHaveLength(4); // includes 2016 resale of parcel 001
  });
});

describe("construction", () => {
  it("garden totals add up and per-unit is sensible", () => {
    const r = estimateConstruction({ ...CONSTRUCTION_DEFAULTS.garden, units: 24, avgUnitSf: 812, depreciationPct: 0 }, 3_600_000);
    const parts = r.land + r.hard + r.site + r.parking + r.contingency + r.soft + r.financing + r.developerFee;
    expect(r.total).toBeCloseTo(parts, 6);
    expect(r.perUnit).toBeGreaterThan(200_000);
    expect(r.perUnit).toBeLessThan(400_000);
    expect(r.askingVsReplacementPct).toBeCloseTo((3_600_000 / r.depreciatedReplacementCost) * 100, 6);
    expect(r.askingVsNewPct).toBeCloseTo((3_600_000 / r.total) * 100, 6);
  });
  it("mid-rise costs more per unit than garden", () => {
    const g = estimateConstruction({ ...CONSTRUCTION_DEFAULTS.garden, units: 100, avgUnitSf: 850, depreciationPct: 0 });
    const m = estimateConstruction({ ...CONSTRUCTION_DEFAULTS.midrise, units: 100, avgUnitSf: 850, depreciationPct: 0 });
    expect(m.perUnit).toBeGreaterThan(g.perUnit);
  });
  it("depreciation lowers replacement cost but never land", () => {
    const base = { ...CONSTRUCTION_DEFAULTS.garden, units: 24, avgUnitSf: 800 };
    const a = estimateConstruction({ ...base, depreciationPct: 0 });
    const b = estimateConstruction({ ...base, depreciationPct: 50 });
    expect(b.depreciatedReplacementCost).toBeCloseTo(a.land + a.totalExLand * 0.5, 6);
    expect(suggestedDepreciationPct(1985, 2026)).toBe(60);
    expect(suggestedDepreciationPct(2015, 2026)).toBe(20);
  });
});

describe("distressed feed", () => {
  it("parses JSON sample and CSV sample", () => {
    const j = parseDistressedFeed(sample("distressed-example.json"));
    expect(j.ok).toHaveLength(4);
    expect(j.errors).toHaveLength(0);
    expect(j.ok[2].caseType).toBe("REO");
    const c = parseDistressedFeed(sample("distressed-example.csv"));
    expect(c.ok[0].units).toBe(20);
    expect(c.ok[0].amountOwed).toBe(1890000);
  });
  it("accepts camelCase and reports validation errors", () => {
    const r = parseDistressedFeed(JSON.stringify({ deals: [{ propertyName: "A", address: "1 Main", caseNumber: "X1", caseType: "Lis Pendens" }, { address: "2 Main", caseType: "foreclosure" }, { address: "3 Main", caseNumber: "Z", caseType: "bogus" }] }));
    expect(r.ok).toHaveLength(1);
    expect(r.ok[0].caseType).toBe("pre-foreclosure");
    expect(r.errors.map((e) => e.index)).toEqual([1, 2]);
  });
  it("normalizes case types and compares secrets", () => {
    expect(normalizeCaseType("Bank Owned")).toBe("REO");
    expect(normalizeCaseType("final judgment")).toBe("foreclosure");
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "ab")).toBe(false);
  });
});

describe("memo", () => {
  const deal = exampleDeal();
  const ctx = { deal, results: analyze(deal), maxOffer: maxOffer(deal), stress: stressTests(deal) };
  it("template memo has all sections and the max offer", () => {
    const m = templateMemo(ctx);
    for (const h of ["## Summary", "## Key Numbers", "## Risks", "## Offer Strategy", "## LOI Bullet Points"]) expect(m).toContain(h);
    expect(m).toContain(ctx.maxOffer.price.toLocaleString("en-US"));
    expect(m).toContain("Not investment advice");
    expect(m).not.toContain("\u0000");
  });
  it("LLM prompt is compact", () => {
    const msgs = buildMessages(ctx);
    expect(msgs).toHaveLength(2);
    const chars = msgs.reduce((a, b) => a + b.content.length, 0);
    expect(chars / 4).toBeLessThan(2500); // ~tokens
    expect(memoFacts(ctx).maxOffer.price).toBe(ctx.maxOffer.price);
  });
});

describe("florida data", () => {
  it("finds counties by name, key, DOR code", () => {
    expect(findCounty("Sarasota County")?.fips).toBe("115");
    expect(findCounty("palm beach")?.key).toBe("palm-beach");
    expect(findCounty("68")?.name).toBe("Sarasota");
  });
});
