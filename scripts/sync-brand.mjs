// Pulls brand assets from BRAND_DIR (default /workspace/aptapp-brand) into the app.
// Usage: npm run brand   — then rebuild. Brand config lives in src/brand.json only.
import fs from "fs";
import path from "path";
const dir = process.env.BRAND_DIR || "/workspace/aptapp-brand";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
if (!fs.existsSync(dir)) { console.log(`No brand dir at ${dir}; keeping current brand.`); process.exit(0); }
const b = JSON.parse(fs.readFileSync(path.join(dir, "brand.json"), "utf8"));
const out = { name: b.name, tagline: b.tagline, primaryColor: b.primaryColor, accentColor: b.accentColor };
fs.writeFileSync(path.join(root, "src/brand.json"), JSON.stringify(out, null, 2) + "\n");
const map = { "icon.png": "icon.png", "logo.png": "logo.png", "icon-192.png": "icon-192.png", "icon-512.png": "icon-512.png", "apple-touch-icon.png": "apple-touch-icon.png", "favicon-32.png": "favicon-32.png" };
for (const [src, dst] of Object.entries(map)) {
  const p = path.join(dir, src);
  if (fs.existsSync(p)) fs.copyFileSync(p, path.join(root, "public", dst));
}
if (fs.existsSync(path.join(dir, "pricing.json"))) fs.copyFileSync(path.join(dir, "pricing.json"), path.join(root, "src/pricing.json"));
console.log(`Brand synced: ${out.name}`);
