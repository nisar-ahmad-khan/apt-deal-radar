/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, CRLF). Also handles '|' or tab if detected. */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const t = text.replace(/^\uFEFF/, "");
  const firstLine = t.split(/\r?\n/, 1)[0] ?? "";
  const d = delimiter ?? (firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : firstLine.includes("|") && !firstLine.includes(",") ? "|" : ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQ = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inQ) {
      if (c === '"') {
        if (t[i + 1] === '"') { field += '"'; i++; } else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === d) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

/** Parse into objects keyed by normalized header (lowercase, non-alnum → _). */
export function parseCsvObjects(text: string): Record<string, string>[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const headers = rows[0].map(normKey);
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
}

export function normKey(k: string): string {
  return k.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (v === undefined || v === null) return NaN;
  const s = String(v).replace(/[$,\s%]/g, "");
  if (s === "") return NaN;
  return Number(s);
}

export function pick(o: Record<string, string>, ...keys: string[]): string {
  for (const k of keys) if (o[k] !== undefined && o[k] !== "") return o[k];
  return "";
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}
