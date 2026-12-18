import { SAMPLE_FMR, SAMPLE_ACS_RENT, SAMPLE_RATES } from "@/data/sampleMarket";
import { findCounty } from "@/data/florida";

export interface DataPoint {
  label: string;
  value: number | null;
  unit: "$/mo" | "%";
  source: string;
  sourceUrl?: string;
  asOf: string;
  sample: boolean;
  note?: string;
}

export interface MarketPanel {
  county: string;
  zip: string;
  fmr: DataPoint[];
  acs: DataPoint[];
  rates: DataPoint[];
  rentcast: DataPoint[];
  warnings: string[];
}

const cache = new Map<string, { at: number; v: unknown }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v as T;
  const v = await fn();
  cache.set(key, { at: Date.now(), v });
  return v;
}
const H6 = 6 * 3600_000;
const timeout = () => AbortSignal.timeout(12_000);

// ---------------- HUD FMR ----------------
const BR_KEYS: [string, string][] = [["Efficiency", "0BR"], ["One-Bedroom", "1BR"], ["Two-Bedroom", "2BR"], ["Three-Bedroom", "3BR"], ["Four-Bedroom", "4BR"]];

export async function getFmr(countyKey: string, zip: string, warnings: string[]): Promise<DataPoint[]> {
  const c = findCounty(countyKey);
  const token = process.env.HUD_API_TOKEN;
  if (token && c) {
    try {
      return await cached(`fmr:${c.fips}:${zip}`, H6, async () => {
        const entity = `12${c.fips}99999`;
        const url = `https://www.huduser.gov/hudapi/public/fmr/data/${entity}`;
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: timeout() });
        if (!res.ok) throw new Error(`HUD HTTP ${res.status}`);
        const j = (await res.json()).data;
        let basic = j.basicdata;
        let scope = `${j.area_name || j.metro_name || c.name + " County"}`;
        if (Array.isArray(basic)) {
          const z = basic.find((b: { zip_code: string }) => b.zip_code === zip);
          if (z) scope = `Small Area FMR, ZIP ${zip}`;
          basic = z ?? basic.find((b: { zip_code: string }) => b.zip_code === "MSA level") ?? basic[0];
        }
        const year = String(basic?.year ?? j.year ?? "");
        return BR_KEYS.map(([k, label]) => ({
          label: `FMR ${label}`, value: Number(basic?.[k]) || null, unit: "$/mo" as const,
          source: `HUD USER FMR API — ${scope}`, sourceUrl: "https://www.huduser.gov/portal/datasets/fmr.html", asOf: `FY${year}`, sample: false,
        }));
      });
    } catch (e) {
      warnings.push(`HUD FMR live call failed (${(e as Error).message}); using sample.`);
    }
  } else if (!token) warnings.push("HUD_API_TOKEN not set — FMRs are SAMPLE data.");
  const s = c && SAMPLE_FMR[c.key];
  if (!s) return [{ label: "FMR", value: null, unit: "$/mo", source: "No sample for this county; set HUD_API_TOKEN", asOf: "—", sample: true }];
  return Object.entries(s.rents).map(([label, v]) => ({
    label: `FMR ${label}`, value: v, unit: "$/mo" as const, source: `SAMPLE (approximate) — ${s.area}`, sourceUrl: "https://www.huduser.gov/portal/datasets/fmr.html", asOf: `FY${s.year}`, sample: true,
  }));
}

// ---------------- Census ACS ----------------
export async function getAcs(countyKey: string, zip: string, warnings: string[]): Promise<DataPoint[]> {
  const c = findCounty(countyKey);
  const key = process.env.CENSUS_API_KEY;
  const year = process.env.ACS_YEAR || "2023";
  const out: DataPoint[] = [];
  const q = async (geo: string, label: string) => {
    const url = `https://api.census.gov/data/${year}/acs/acs5?get=NAME,B25064_001E&${geo}${key ? `&key=${key}` : ""}`;
    return cached(`acs:${url}`, H6, async () => {
      const res = await fetch(url, { signal: timeout(), redirect: "manual" });
      if (res.status !== 200) throw new Error(res.status === 302 ? "Census now requires CENSUS_API_KEY" : `Census HTTP ${res.status}`);
      const j = (await res.json()) as string[][];
      const v = Number(j[1][1]);
      return { label, value: v > 0 ? v : null, unit: "$/mo" as const, source: `Census ACS 5-yr B25064 — ${j[1][0]}`, sourceUrl: "https://data.census.gov/table/ACSDT5Y2023.B25064", asOf: `ACS ${Number(year) - 4}-${year}`, sample: false } satisfies DataPoint;
    });
  };
  try {
    if (zip) out.push(await q(`for=zip%20code%20tabulation%20area:${zip}`, `Median gross rent, ZIP ${zip}`));
    if (c) out.push(await q(`for=county:${c.fips}&in=state:12`, `Median gross rent, ${c.name} County`));
    return out;
  } catch (e) {
    warnings.push(`Census ACS live call failed (${(e as Error).message}); using sample.`);
  }
  const s = c && SAMPLE_ACS_RENT[c.key];
  if (!s) return [{ label: "Median gross rent", value: null, unit: "$/mo", source: "No sample for this county; set CENSUS_API_KEY", asOf: "—", sample: true }];
  return [{ label: `Median gross rent, ${s.name}`, value: s.medianGrossRent, unit: "$/mo", source: "SAMPLE (approximate) — Census ACS B25064", sourceUrl: "https://data.census.gov/table/ACSDT5Y2023.B25064", asOf: s.vintage, sample: true }];
}

// ---------------- FRED ----------------
async function fredSeries(id: keyof typeof SAMPLE_RATES, warnings: string[]): Promise<DataPoint> {
  const label = SAMPLE_RATES[id].label;
  const key = process.env.FRED_API_KEY;
  try {
    return await cached(`fred:${id}`, H6, async () => {
      if (key) {
        const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${id}&api_key=${key}&file_type=json&sort_order=desc&limit=10`;
        const res = await fetch(url, { signal: timeout() });
        if (!res.ok) throw new Error(`FRED HTTP ${res.status}`);
        const obs = ((await res.json()).observations as { date: string; value: string }[]).find((o) => o.value !== ".");
        if (!obs) throw new Error("no observations");
        return { label, value: Number(obs.value), unit: "%" as const, source: `FRED API series ${id}`, sourceUrl: `https://fred.stlouisfed.org/series/${id}`, asOf: obs.date, sample: false };
      }
      // Keyless public CSV endpoint
      const since = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
      const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${since}`, { signal: timeout() });
      if (!res.ok) throw new Error(`FRED CSV HTTP ${res.status}`);
      const rows = (await res.text()).trim().split(/\r?\n/).slice(1).map((l) => l.split(",")).filter((r) => r[1] && r[1] !== ".");
      const last = rows[rows.length - 1];
      if (!last) throw new Error("no rows");
      return { label, value: Number(last[1]), unit: "%" as const, source: `FRED series ${id} (public CSV)`, sourceUrl: `https://fred.stlouisfed.org/series/${id}`, asOf: last[0], sample: false };
    });
  } catch (e) {
    warnings.push(`FRED ${id} failed (${(e as Error).message}); using sample.`);
    const s = SAMPLE_RATES[id];
    return { label, value: s.value, unit: "%", source: `SAMPLE — FRED ${id}`, sourceUrl: `https://fred.stlouisfed.org/series/${id}`, asOf: s.date, sample: true };
  }
}

export async function getRates(warnings: string[]): Promise<DataPoint[]> {
  return Promise.all([fredSeries("DGS10", warnings), fredSeries("MORTGAGE30US", warnings)]);
}

// ---------------- RentCast (optional, paid) ----------------
export async function getRentcast(zip: string, warnings: string[]): Promise<DataPoint[]> {
  const key = process.env.RENTCAST_API_KEY;
  if (!key || !zip) return [];
  try {
    return await cached(`rentcast:${zip}`, 24 * 3600_000, async () => {
      const res = await fetch(`https://api.rentcast.io/v1/markets?zipCode=${zip}&dataType=Rental&historyRange=1`, { headers: { "X-Api-Key": key, accept: "application/json" }, signal: timeout() });
      if (!res.ok) throw new Error(`RentCast HTTP ${res.status}`);
      const j = await res.json();
      const r = j.rentalData ?? {};
      const asOf = (r.lastUpdatedDate || "").slice(0, 10);
      const pts: DataPoint[] = [
        { label: `Median asking rent, ZIP ${zip}`, value: r.medianRent ?? null, unit: "$/mo", source: "RentCast Markets API", sourceUrl: "https://www.rentcast.io/api", asOf, sample: false },
      ];
      for (const b of r.dataByBedrooms ?? []) pts.push({ label: `Median rent ${b.bedrooms}BR, ZIP ${zip}`, value: b.medianRent ?? null, unit: "$/mo", source: "RentCast Markets API", sourceUrl: "https://www.rentcast.io/api", asOf, sample: false });
      return pts;
    });
  } catch (e) {
    warnings.push(`RentCast failed (${(e as Error).message}).`);
    return [];
  }
}

export async function getMarketPanel(county: string, zip: string): Promise<MarketPanel> {
  const warnings: string[] = [];
  const [fmr, acs, rates, rentcast] = await Promise.all([getFmr(county, zip, warnings), getAcs(county, zip, warnings), getRates(warnings), getRentcast(zip, warnings)]);
  return { county, zip, fmr, acs, rates, rentcast, warnings };
}
