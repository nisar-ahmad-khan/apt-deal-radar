import { getMarketPanel } from "@/lib/market";
import { json } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const u = new URL(req.url);
  const county = u.searchParams.get("county") || "sarasota";
  const zip = (u.searchParams.get("zip") || "").replace(/\D/g, "").slice(0, 5);
  return json(await getMarketPanel(county, zip));
}
