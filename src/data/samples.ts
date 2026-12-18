import fs from "fs";
import path from "path";
import { parseCompsCsv } from "@/lib/comps";
import { parseDistressedFeed } from "@/lib/distressed";

const read = (f: string) => fs.readFileSync(path.join(process.cwd(), "public", "samples", f), "utf8");

export function sampleComps() {
  return parseCompsCsv(read("comps-example.csv"), "EXAMPLE dataset (fictional)");
}
export function sampleDistressed() {
  return parseDistressedFeed(read("distressed-example.json"), "sample").ok;
}
