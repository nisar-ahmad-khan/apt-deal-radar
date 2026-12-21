import type { DealInput } from "./underwriting";
import { FL_COUNTIES } from "@/data/florida";
import { withUnits } from "./dealEdit";

/** One apartment parcel from the Florida property roll (table fl_parcels, filled by bots/owners). */
export interface FlParcel {
  id: string;
  countyNo: string;
  county: string;
  address: string;
  city: string;
  zip: string;
  units: number;
  yearBuilt: number | null;
  justValue: number | null;
  lastSalePrice: number | null;
  lastSaleYear: number | null;
  ownerName: string;
  ownerMailingAddress: string;
  rollYear: string;
}

const SUFFIXES = new Set(["STREET", "ST", "AVENUE", "AVE", "AV", "ROAD", "RD", "DRIVE", "DR", "BOULEVARD", "BLVD", "LANE", "LN", "COURT", "CT", "CIRCLE", "CIR", "PLACE", "PL", "TERRACE", "TER", "PARKWAY", "PKWY", "HIGHWAY", "HWY", "WAY", "TRAIL", "TRL", "LOOP", "PATH", "PIKE"]);
const DIRECTIONS = new Set(["N", "S", "E", "W", "NE", "NW", "SE", "SW", "NORTH", "SOUTH", "EAST", "WEST", "NORTHEAST", "NORTHWEST", "SOUTHEAST", "SOUTHWEST"]);
const UNIT_WORDS = new Set(["APT", "UNIT", "STE", "SUITE", "BLDG", "BUILDING", "LOT"]);

/** Same key as bots/owners/ingest_fl_owners.py: house number + street name (no directions or street type) + ZIP5. */
export function addressKey(street: string, zip: string): string {
  const toks = (street || "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const z = (zip || "").replace(/\D/g, "").slice(0, 5);
  if (!toks.length || z.length < 5) return "";
  const num = toks[0].match(/^(\d+)/)?.[1];
  if (!num) return "";
  let rest = toks.slice(1);
  if (rest[0] && /^\d+$/.test(rest[0])) rest = rest.slice(1);
  const core: string[] = [];
  for (const t of rest) {
    if (UNIT_WORDS.has(t)) break;
    if (DIRECTIONS.has(t)) continue;
    core.push(t);
  }
  if (core.length > 1 && SUFFIXES.has(core[core.length - 1])) core.pop();
  return core.length ? `${num} ${core.join(" ")} ${z}` : "";
}

/** '1860 Phillippi Shores Dr, Sarasota, FL 34231' -> '1860 PHILLIPPI SHORES 34231'. */
export function fullAddressKey(address: string): string {
  const zips = (address || "").match(/\b\d{5}(?:-\d{4})?\b/g);
  return zips ? addressKey((address || "").split(",")[0], zips[zips.length - 1]) : "";
}

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Current tax bill estimate: the roll's just (market) value x the county millage. */
export function estimatedCurrentTaxes(p: FlParcel, millage: number): number | null {
  return p.justValue && millage ? Math.round((p.justValue * millage) / 1000) : null;
}

/** Put the roll's facts into the deal: name, year built, county (and its millage), units, current taxes. */
export function applyParcel(d: DealInput, p: FlParcel): DealInput {
  const c = FL_COUNTIES.find((x) => Number(x.dorCode) === Number(p.countyNo));
  let out: DealInput = { ...d, name: titleCase(p.address) || d.name, yearBuilt: p.yearBuilt || d.yearBuilt };
  if (c) out = { ...out, county: c.key, tax: { ...out.tax, millage: c.millage } };
  if (p.units > 0) out = withUnits(out, p.units);
  const taxes = estimatedCurrentTaxes(p, out.tax.millage);
  if (taxes) out = { ...out, expenses: { ...out.expenses, taxes } };
  return out;
}
