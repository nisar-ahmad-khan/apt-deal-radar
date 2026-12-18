import { parseCsvObjects, num, pick } from "./csv";
import { FL_COUNTIES } from "@/data/florida";

export interface Comp {
  id: string;
  name: string;
  address: string;
  city: string;
  county: string;
  saleDate: string; // YYYY-MM or YYYY-MM-DD
  price: number;
  units: number;
  sf: number;
  yearBuilt: number;
  noi: number; // NaN if unknown
  reportedCapPct: number; // NaN if unknown
  source: string;
}

export interface CompMetrics extends Comp {
  pricePerUnit: number;
  pricePerSf: number;
  impliedCapPct: number; // from NOI if known, else reported, else NaN
  capBasis: "NOI" | "reported" | "subject NOI/unit" | "n/a";
}

const median = (xs: number[]) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const mean = (xs: number[]) => {
  const v = xs.filter((x) => Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
};

/**
 * @param subjectNoiPerUnit optional: when a comp has no NOI/cap, estimate its cap
 * using the subject's NOI per unit (clearly labeled basis).
 */
export function compMetrics(c: Comp, subjectNoiPerUnit?: number): CompMetrics {
  const pricePerUnit = c.units > 0 ? c.price / c.units : NaN;
  const pricePerSf = c.sf > 0 ? c.price / c.sf : NaN;
  let impliedCapPct = NaN;
  let capBasis: CompMetrics["capBasis"] = "n/a";
  if (Number.isFinite(c.noi) && c.noi > 0) { impliedCapPct = (c.noi / c.price) * 100; capBasis = "NOI"; }
  else if (Number.isFinite(c.reportedCapPct) && c.reportedCapPct > 0) { impliedCapPct = c.reportedCapPct; capBasis = "reported"; }
  else if (subjectNoiPerUnit && c.units > 0) { impliedCapPct = ((subjectNoiPerUnit * c.units) / c.price) * 100; capBasis = "subject NOI/unit"; }
  return { ...c, pricePerUnit, pricePerSf, impliedCapPct, capBasis };
}

export interface CompSummary {
  count: number;
  medianPricePerUnit: number;
  medianPricePerSf: number;
  medianCapPct: number;
  meanCapPct: number;
  impliedValueByPpu: number;
  impliedValueByPsf: number;
  impliedValueByCap: number;
}

export function summarizeComps(comps: CompMetrics[], subject?: { units: number; sf: number; noi: number }): CompSummary {
  const mPpu = median(comps.map((c) => c.pricePerUnit));
  const mPsf = median(comps.map((c) => c.pricePerSf));
  const mCap = median(comps.map((c) => c.impliedCapPct));
  return {
    count: comps.length,
    medianPricePerUnit: mPpu,
    medianPricePerSf: mPsf,
    medianCapPct: mCap,
    meanCapPct: mean(comps.map((c) => c.impliedCapPct)),
    impliedValueByPpu: subject ? mPpu * subject.units : NaN,
    impliedValueByPsf: subject ? mPsf * subject.sf : NaN,
    impliedValueByCap: subject && mCap > 0 ? subject.noi / (mCap / 100) : NaN,
  };
}

let idc = 0;
const newId = () => `c_${Date.now().toString(36)}_${(idc++).toString(36)}`;

/** Generic comps CSV: name,address,city,county,sale_date,price,units,sf,year_built,noi,cap_rate */
export function parseCompsCsv(text: string, source = "User upload"): Comp[] {
  return parseCsvObjects(text)
    .map((o) => ({
      id: newId(),
      name: pick(o, "name", "property_name", "property"),
      address: pick(o, "address", "street", "phy_addr1"),
      city: pick(o, "city", "phy_city"),
      county: pick(o, "county"),
      saleDate: pick(o, "sale_date", "date", "sold", "closed"),
      price: num(pick(o, "price", "sale_price", "sold_price")),
      units: num(pick(o, "units", "unit_count", "no_res_unts")),
      sf: num(pick(o, "sf", "sqft", "square_feet", "building_sf", "tot_lvg_area")),
      yearBuilt: num(pick(o, "year_built", "yr_built", "act_yr_blt")),
      noi: num(pick(o, "noi")),
      reportedCapPct: num(pick(o, "cap_rate", "cap", "cap_rate_pct")),
      source: pick(o, "source") || source,
    }))
    .filter((c) => Number.isFinite(c.price) && c.price > 0);
}

/**
 * Florida DOR NAL (Name-Address-Legal) style file loader. NAL files carry the
 * two most recent sales per parcel (SALE_PRC1/SALE_YR1/SALE_MO1/QUAL_CD1, ...2),
 * use code DOR_UC (003 = multifamily 10+ units, 008 = multifamily <10),
 * NO_RES_UNTS, TOT_LVG_AREA, ACT_YR_BLT, PHY_ADDR1, PHY_CITY, CO_NO.
 * SDF (sale data file) rows without unit counts are accepted but $/unit will be blank.
 */
export function parseFloridaDorCsv(text: string, opts: { minPrice?: number; qualifiedOnly?: boolean; sinceYear?: number } = {}): Comp[] {
  const minPrice = opts.minPrice ?? 250_000;
  const qualifiedOnly = opts.qualifiedOnly ?? true;
  const sinceYear = opts.sinceYear ?? 0;
  const rows = parseCsvObjects(text);
  const out: Comp[] = [];
  for (const o of rows) {
    const uc = pick(o, "dor_uc").padStart(3, "0");
    if (uc && !["003", "008"].includes(uc)) continue;
    const county = FL_COUNTIES.find((c) => c.dorCode === String(Number(pick(o, "co_no"))))?.name ?? pick(o, "co_no");
    const sales: { prc: string; yr: string; mo: string; q: string }[] = [];
    if (pick(o, "sale_prc1", "sale_prc")) sales.push({ prc: pick(o, "sale_prc1", "sale_prc"), yr: pick(o, "sale_yr1", "sale_yr"), mo: pick(o, "sale_mo1", "sale_mo"), q: pick(o, "qual_cd1", "qual_cd") });
    if (pick(o, "sale_prc2")) sales.push({ prc: pick(o, "sale_prc2"), yr: pick(o, "sale_yr2"), mo: pick(o, "sale_mo2"), q: pick(o, "qual_cd2") });
    for (const s of sales) {
      const price = num(s.prc);
      const yr = num(s.yr);
      if (!(price >= minPrice)) continue;
      if (sinceYear && yr < sinceYear) continue;
      // DOR qualification codes 01 and 02 are arm's-length qualified sales
      if (qualifiedOnly && s.q && !["01", "02", "1", "2"].includes(s.q)) continue;
      out.push({
        id: newId(),
        name: pick(o, "own_name") ? `Parcel ${pick(o, "parcel_id")}` : pick(o, "parcel_id"),
        address: pick(o, "phy_addr1"),
        city: pick(o, "phy_city"),
        county,
        saleDate: Number.isFinite(yr) ? `${yr}-${String(num(s.mo) || 1).padStart(2, "0")}` : "",
        price,
        units: num(pick(o, "no_res_unts")),
        sf: num(pick(o, "tot_lvg_area")),
        yearBuilt: num(pick(o, "act_yr_blt", "eff_yr_blt")),
        noi: NaN,
        reportedCapPct: NaN,
        source: `FL DOR NAL/SDF (parcel ${pick(o, "parcel_id")})`,
      });
    }
  }
  return out;
}

export function detectCsvKind(text: string): "dor" | "generic" {
  const head = text.slice(0, 2000).toUpperCase();
  return head.includes("DOR_UC") || head.includes("SALE_PRC") || head.includes("CO_NO") ? "dor" : "generic";
}
