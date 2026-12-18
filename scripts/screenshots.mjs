// Headless screenshots of key screens. Usage: BASE_URL=http://localhost:3210 node scripts/screenshots.mjs
import { chromium } from "playwright-core";
import fs from "fs";
const BASE = process.env.BASE_URL || "http://localhost:3000";
const exe = process.env.CHROME_PATH || ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find((p) => fs.existsSync(p));
fs.mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const shot = async (name, full = true) => { await page.addStyleTag({ content: "header.sticky{position:static!important}" }); await page.waitForTimeout(600); await page.screenshot({ path: `screenshots/${name}.png`, fullPage: full }); console.log(`screenshots/${name}.png`); };

await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
await shot("01-landing");

await page.goto(`${BASE}/app?example=1`, { waitUntil: "networkidle" });
await page.waitForSelector("text=Max offer");
await page.getByRole("button", { name: /Save to pipeline/ }).click();
await page.waitForSelector("text=Saved to pipeline");
await page.getByRole("button", { name: /Generate deal memo/ }).click();
await page.waitForSelector(".memo h2");
await shot("02-underwriting-results");
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: "screenshots/02b-underwriting-results-top.png" });
console.log("screenshots/02b-underwriting-results-top.png");

await page.goto(`${BASE}/app/distressed`, { waitUntil: "networkidle" });
await page.waitForSelector("table a:has-text(\"Underwrite this\")");
await shot("03-distressed");

await page.locator("table a", { hasText: "Underwrite this" }).first().click();
await page.waitForSelector("text=Case");
await page.waitForSelector("text=Max offer");
await shot("04-underwrite-from-distressed", false);
await page.goto(`${BASE}/app?example=1`, { waitUntil: "networkidle" });
await page.waitForSelector("text=Max offer");

for (const [p, n] of [["/app/comps", "05-comps"], ["/app/construction", "06-construction"], ["/app/market", "07-market"], ["/app/deals", "08-pipeline"], ["/app/account", "09-plan-usage"]]) {
  await page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });
  await shot(n);
}

const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const mp = await m.newPage();
await mp.goto(`${BASE}/app?example=1`, { waitUntil: "networkidle" });
await mp.waitForTimeout(800);
await mp.screenshot({ path: "screenshots/10-mobile-underwrite.png" });
console.log("screenshots/10-mobile-underwrite.png");
await mp.locator("text=Returns at purchase price").scrollIntoViewIfNeeded();
await mp.waitForTimeout(300);
await mp.screenshot({ path: "screenshots/11-mobile-results.png" });
console.log("screenshots/11-mobile-results.png");
await browser.close();
