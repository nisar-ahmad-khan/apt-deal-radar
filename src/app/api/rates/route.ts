import { getRates } from "@/lib/market";
import { json } from "@/lib/http";
export const dynamic = "force-dynamic";

/** Today's 10-year Treasury and 30-year mortgage rates (FRED public data, cached). */
export async function GET() {
  const warnings: string[] = [];
  const rates = await getRates(warnings);
  return json({ rates: rates.filter((r) => r.value !== null && !r.sample) });
}
