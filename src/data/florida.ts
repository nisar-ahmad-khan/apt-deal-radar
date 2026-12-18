/**
 * Florida county reference data.
 * millage: APPROXIMATE total non-homestead millage (county + school + typical
 * independent districts, unincorporated area), tax roll 2025. These are
 * editable assumptions — verify against the county Tax Collector / TRIM notice
 * for the specific parcel (city millage can add 3–7 mills).
 * dorCode: Florida DOR county number used in SDF/NAL files.
 * fips: 3-digit county FIPS (state 12).
 */
export interface FlCounty {
  key: string;
  name: string;
  fips: string;
  dorCode: string;
  millage: number;
}

export const FL_COUNTIES: FlCounty[] = [
  { key: "sarasota", name: "Sarasota", fips: "115", dorCode: "68", millage: 13.2 },
  { key: "manatee", name: "Manatee", fips: "081", dorCode: "51", millage: 14.6 },
  { key: "hillsborough", name: "Hillsborough", fips: "057", dorCode: "39", millage: 19.0 },
  { key: "pinellas", name: "Pinellas", fips: "103", dorCode: "62", millage: 18.4 },
  { key: "charlotte", name: "Charlotte", fips: "015", dorCode: "18", millage: 15.5 },
  { key: "lee", name: "Lee", fips: "071", dorCode: "46", millage: 15.0 },
  { key: "collier", name: "Collier", fips: "021", dorCode: "21", millage: 11.5 },
  { key: "pasco", name: "Pasco", fips: "101", dorCode: "61", millage: 17.5 },
  { key: "polk", name: "Polk", fips: "105", dorCode: "63", millage: 17.2 },
  { key: "orange", name: "Orange", fips: "095", dorCode: "58", millage: 17.6 },
  { key: "duval", name: "Duval", fips: "031", dorCode: "26", millage: 18.6 },
  { key: "miami-dade", name: "Miami-Dade", fips: "086", dorCode: "23", millage: 19.2 },
  { key: "broward", name: "Broward", fips: "011", dorCode: "16", millage: 19.4 },
  { key: "palm-beach", name: "Palm Beach", fips: "099", dorCode: "60", millage: 18.6 },
];

export const MILLAGE_SOURCE = "Approximate 2025 non-homestead total millage (unincorporated). Editable assumption — verify on the county TRIM notice.";

export function findCounty(nameOrKey: string): FlCounty | undefined {
  const k = nameOrKey.trim().toLowerCase().replace(/ county$/, "").replace(/\s+/g, "-");
  return FL_COUNTIES.find((c) => c.key === k || c.name.toLowerCase() === nameOrKey.trim().toLowerCase().replace(/ county$/, "") || c.dorCode === nameOrKey.trim() || c.fips === nameOrKey.trim());
}
