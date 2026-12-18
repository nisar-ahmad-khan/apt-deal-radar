import { getStore } from "@/lib/db";
import { parseCompsCsv, parseFloridaDorCsv, detectCsvKind } from "@/lib/comps";
import { sampleComps } from "@/data/samples";
import { json, bad } from "@/lib/http";
export const dynamic = "force-dynamic";

export async function GET() {
  return json({ comps: await getStore().listComps() });
}

/** body: { csv: string, kind?: "auto"|"generic"|"dor", sinceYear?: number } or { loadSample: true } */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const store = getStore();
  if (body?.loadSample) {
    const c = sampleComps();
    await store.addComps(c);
    return json({ added: c.length, kind: "sample" });
  }
  if (body?.comp) {
    const c = parseCompsCsv(`name,address,city,county,sale_date,price,units,sf,year_built,noi,cap_rate\n${[body.comp.name, body.comp.address, body.comp.city, body.comp.county, body.comp.saleDate, body.comp.price, body.comp.units, body.comp.sf, body.comp.yearBuilt, body.comp.noi, body.comp.capRate].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")}`, "Manual entry");
    if (!c.length) return bad("price required");
    await store.addComps(c);
    return json({ added: 1, kind: "manual" });
  }
  const csv = String(body?.csv ?? "");
  if (!csv.trim()) return bad("csv required");
  const kind = body?.kind && body.kind !== "auto" ? body.kind : detectCsvKind(csv);
  const comps = kind === "dor" ? parseFloridaDorCsv(csv, { sinceYear: Number(body?.sinceYear) || 0 }) : parseCompsCsv(csv);
  await store.addComps(comps);
  return json({ added: comps.length, kind });
}

export async function DELETE() {
  await getStore().clearComps();
  return json({ ok: true });
}
