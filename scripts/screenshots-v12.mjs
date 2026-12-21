// v1.2 screenshots: Grok Bot connect, distressed search/leads, alerts, account deletion, legal pages.
// Usage: BASE_URL=http://localhost:3210 node scripts/screenshots-v12.mjs
import { chromium } from "playwright-core";
import fs from "fs";
const BASE = process.env.BASE_URL || "http://localhost:3210";
// Each run signs up a fresh demo account (name + email + password).
const PASSWORD = "Demo-pass-2026";
const OUT = "screenshots/v1.2";
fs.mkdirSync(OUT, { recursive: true });
const exe = process.env.CHROME_PATH || ["/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
await m.addInitScript(() => sessionStorage.setItem("yw.tour.dismissed", "1"));
const p = await m.newPage();
const shot = async (n, full = false) => {
  if (full) await p.addStyleTag({ content: "header.sticky{position:static!important} nav.fixed{display:none!important}" });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
  console.log(`${OUT}/${n}.png`);
};
const api = (path, method = "GET", body, headers = {}) => p.evaluate(async ([path, method, body, headers]) => {
  const r = await fetch(path, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}, [path, method, body, headers]);

await p.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await p.goto(`${BASE}/signup`, { waitUntil: "networkidle" });
await p.fill('input[autocomplete="new-password"]', PASSWORD);
await p.fill('input[autocomplete="name"]', "Raymond Demo");
await p.fill('input[type="email"]', `demo-v12+${Date.now()}@yieldwren.test`);
await p.click('button:has-text("Enter")');
await p.waitForURL(/\/app/);
await api("/api/onboarding", "POST", { done: true }).catch(() => {});

await p.goto(`${BASE}/app/grok`, { waitUntil: "networkidle" });
await shot("01-connect-grok-not-connected", true);
const g = await api("/api/grok");
const token = g.setupPrompt.match(/ywg_[0-9a-f]{48}/)[0];
await api("/api/grok/ping", "POST", { status: "connected" }, { authorization: `Bearer ${token}` });
await p.goto(`${BASE}/app/grok`, { waitUntil: "networkidle" });
await shot("02-connect-grok-connected");

await p.goto(`${BASE}/app/distressed?new=1`, { waitUntil: "networkidle" });
await p.click('button:has-text("Not now")').catch(() => {});
await p.fill('textarea', "Sarasota County, Manatee County");
await p.locator('input[placeholder="any"]').first().fill("150");
await p.locator('input[placeholder="$ any"]').nth(1).fill("6000000");
await p.locator('input[placeholder="My Gulf Coast box"]').fill("Gulf Coast 10-150 units");
await shot("03-new-search-form", true);
await p.click('[data-testid="save-search"]');
await p.waitForSelector('[data-testid="search-card"]');
await shot("04-saved-search-send-to-grok");

// Grok Bot posts leads to the personal webhook (simulated), then user comes back.
const s = (await api("/api/searches")).searches[0];
const today = new Date();
const iso = (d) => new Date(today.getTime() + d * 864e5).toISOString().slice(0, 10);
await api("/api/distressed", "POST", { deals: [
  { property_name: "Bayview Terrace (DEMO)", address: "4100 Example Blvd, Sarasota, FL 34233", county: "Sarasota", units: 32, case_number: "DEMO-2026-CA-0412", case_type: "foreclosure", filing_date: iso(-140), auction_date: iso(17), lender: "Demo Bank", amount_owed: 3150000, est_value: 4400000, source_url: "https://example.com/demo-docket", search_id: s.id },
  { property_name: "Palm Grove Flats (DEMO)", address: "77 Sample Ave, Bradenton, FL 34205", county: "Manatee", units: 18, case_number: "DEMO-2026-CA-0977", case_type: "pre-foreclosure", filing_date: iso(-5), lender: "Sample Credit Union", amount_owed: 1650000, est_value: 2300000, source_url: "https://example.com/demo-docket-2", search_id: s.id },
] }, { authorization: `Bearer ${token}` });
await p.evaluate(() => sessionStorage.removeItem("yw.refresh.asked"));
await p.goto(`${BASE}/app/distressed`, { waitUntil: "networkidle" });
await p.waitForSelector('[data-testid="refresh-prompt"]');
await shot("05-distressed-banner-refresh-prompt");
await p.click('button:has-text("Not now")');
await p.locator('[data-testid="lead-card"]').first().scrollIntoViewIfNeeded();
await shot("06-lead-cards");
await p.locator('[data-testid="lead-card"] summary').first().click();
await p.locator('[data-testid="lead-card"]').first().scrollIntoViewIfNeeded();
await shot("07-lead-details-open");
await p.goto(`${BASE}/app`, { waitUntil: "networkidle" });
await p.click('[data-testid="bell"]');
await shot("08-alerts-bell");
await p.goto(`${BASE}/app/distressed`, { waitUntil: "networkidle" });
await p.click('button:has-text("Searches")');
await p.locator('[data-testid="auto-alerts"]').first().scrollIntoViewIfNeeded();
await shot("09-auto-alerts-locked-free");
await api("/api/plan", "POST", { planId: "pro" });
await p.reload({ waitUntil: "networkidle" });
await p.click('button:has-text("Not now")').catch(() => {});
await p.click('button:has-text("Searches")');
await p.locator('[data-testid="auto-alerts"] button[role="switch"]').first().click();
await p.waitForTimeout(800);
await p.locator('[data-testid="auto-alerts"]').first().scrollIntoViewIfNeeded();
await shot("10-auto-alerts-on-pro");
await p.goto(`${BASE}/app?distressed=${(await api("/api/distressed")).deals.find((d) => d.caseNumber === "DEMO-2026-CA-0412").id}`, { waitUntil: "networkidle" });
await p.waitForTimeout(1200);
await shot("11-underwrite-prefilled-from-lead");
await p.goto(`${BASE}/app/account`, { waitUntil: "networkidle" });
await p.click('summary:has-text("Account & settings")');
await p.locator('[data-testid="delete-account"]').scrollIntoViewIfNeeded();
await shot("12-account-delete");
await p.goto(`${BASE}/privacy`, { waitUntil: "networkidle" });
await shot("13-privacy");
await p.goto(`${BASE}/terms`, { waitUntil: "networkidle" });
await shot("14-terms");
// clean up the demo account
await p.goto(`${BASE}/login`);
await m.request.delete(`${BASE}/api/account`);
await browser.close();
