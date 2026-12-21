import { createClient } from "@supabase/supabase-js";
import { json, bad } from "@/lib/http";
import { fullAddressKey, type FlParcel } from "@/lib/parcels";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;
const COLS = "id,county_no,county,address,city,zip,units,year_built,just_value,last_sale_price,last_sale_year,owner_name,owner_address,owner_city,owner_state,owner_zip,roll_year";

const toParcel = (r: Row): FlParcel => ({
  id: String(r.id),
  countyNo: String(r.county_no ?? ""),
  county: String(r.county ?? ""),
  address: String(r.address ?? ""),
  city: String(r.city ?? ""),
  zip: String(r.zip ?? ""),
  units: Number(r.units ?? 0),
  yearBuilt: r.year_built ? Number(r.year_built) : null,
  justValue: r.just_value ? Number(r.just_value) : null,
  lastSalePrice: r.last_sale_price ? Number(r.last_sale_price) : null,
  lastSaleYear: r.last_sale_year ? Number(r.last_sale_year) : null,
  ownerName: String(r.owner_name ?? ""),
  ownerMailingAddress: [r.owner_address, r.owner_city, [r.owner_state, r.owner_zip].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  rollYear: String(r.roll_year ?? ""),
});

/** GET ?address=1860 Phillippi Shores Dr, Sarasota, FL 34231 (or ?id=<fl_parcels id>) -> { parcel } from the Florida property roll, or null. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const address = params.get("address") ?? "";
  const id = params.get("id") ?? ""; // a parcel the owners bot already linked to a lead
  const key = fullAddressKey(address);
  if (!key && !id) return bad("address with a house number and ZIP, or a parcel id, required");
  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return json({ parcel: null });
  const sb = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  if (id) {
    const { data } = await sb.from("fl_parcels").select(COLS).eq("id", id).limit(1);
    if (data?.length) return json({ parcel: toParcel(data[0] as Row) });
    if (!key) return json({ parcel: null });
  }
  let { data, error } = await sb.from("fl_parcels").select(COLS).eq("address_key", key).limit(20);
  if (error) return json({ parcel: null });
  if (!data?.length) {
    // Same house number and ZIP with the street spelled differently: only if every candidate has one owner.
    const parts = key.split(" ");
    const near = (await sb.from("fl_parcels").select(COLS).like("address_key", `${parts[0]} % ${parts[parts.length - 1]}`).limit(20)).data ?? [];
    if (near.length && new Set(near.map((r) => r.owner_name)).size === 1) data = near;
  }
  if (!data?.length) return json({ parcel: null });
  const best = data.reduce((a, b) => (Number(b.units ?? 0) > Number(a.units ?? 0) ? b : a));
  return json({ parcel: toParcel(best as Row) });
}
