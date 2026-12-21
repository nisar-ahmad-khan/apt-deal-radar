// v1.1 screenshots (mobile-first). Usage: BASE_URL=http://localhost:3210 node scripts/screenshots-v11.mjs
import { chromium } from "playwright-core";
import fs from "fs";
const BASE = process.env.BASE_URL || "http://localhost:3000";
// Each run signs up a fresh demo account (name + email + password).
const PASSWORD = "Demo-pass-2026";
const OUT = "screenshots/v1.1";
fs.mkdirSync(OUT, { recursive: true });
const exe = process.env.CHROME_PATH || ["/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const log = (n) => console.log(`${OUT}/${n}.png`);

const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
const p = await m.newPage();
const shot = async (n, full = false) => {
  if (full) await p.addStyleTag({ content: "header.sticky{position:static!important} nav.fixed{display:none!important}" });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
  log(n);
};

// gated page redirects to login
await p.goto(`${BASE}/app`, { waitUntil: "networkidle" });
if (!p.url().includes("/login")) throw new Error("gate failed: " + p.url());
await shot("01-login");
await p.goto(`${BASE}/signup`, { waitUntil: "networkidle" });
await p.fill('input[autocomplete="new-password"]', PASSWORD);
await p.fill('input[autocomplete="name"]', "Raymond Demo");
await p.fill('input[type="email"]', `demo+${Date.now()}@yieldwren.test`);
await p.click('button:has-text("Enter")');
await p.waitForSelector('[role="dialog"]');
await shot("02-onboarding-welcome");
await p.click('button[aria-label="Next"]');
await shot("03-onboarding-distressed");
await p.click('button[aria-label="Next"]');
await p.click('button[aria-label="Next"]');
await p.waitForSelector('text=Get Grok Bot');
const href = await p.getAttribute('a:has-text("Get Grok Bot")', "href");
console.log("Grok Bot button href (iPhone UA):", href);
await shot("04-onboarding-grokbot");
await p.click('button[aria-label="Next"]');
await shot("05-onboarding-lets-go");
await p.click('button[aria-label="Start"]');
await p.waitForSelector("text=Verdict");
await p.evaluate(() => window.scrollTo(0, 0));
await shot("06-results-key-numbers");
await p.locator('summary:has-text("Max offer details")').scrollIntoViewIfNeeded();
await p.evaluate(() => window.scrollBy(0, 200));
await shot("07-results-dropdowns-closed");
await p.locator('summary:has-text("Stress tests")').click();
await p.locator('summary:has-text("Stress tests")').scrollIntoViewIfNeeded();
await p.evaluate(() => window.scrollBy(0, -70));
await shot("08-results-dropdown-open-stress");
await p.locator('summary:has-text("Stress tests")').click();
await shot("09-underwrite-full-closed", true);
fs.mkdirSync("public/screenshots", { recursive: true });
for (const [path, name] of [["/app/distressed", "10-distressed"], ["/app/comps", "11-comps"], ["/app/market", "12-market"], ["/app/account", "13-plan"]]) {
  await p.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  await shot(name);
}
await p.goto(`${BASE}/app?example=1`, { waitUntil: "networkidle" });
await p.waitForSelector("text=Verdict");
await p.screenshot({ path: "public/screenshots/mobile-1.png" });

// Desktop
const d = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const dp = await d.newPage();
await dp.goto(`${BASE}/`, { waitUntil: "networkidle" });
await dp.screenshot({ path: `${OUT}/20-desktop-landing.png` }); log("20-desktop-landing");
await dp.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await dp.goto(`${BASE}/signup`, { waitUntil: "networkidle" });
await dp.fill('input[autocomplete="new-password"]', PASSWORD);
await dp.fill('input[autocomplete="name"]', "Desk Demo");
await dp.fill('input[type="email"]', `desk+${Date.now()}@yieldwren.test`);
await dp.click('button:has-text("Enter")');
await dp.waitForSelector('[role="dialog"]');
await dp.click('button:has-text("Skip")');
await dp.goto(`${BASE}/app?example=1`, { waitUntil: "networkidle" });
await dp.waitForSelector("text=Verdict");
await dp.waitForTimeout(500);
await dp.screenshot({ path: `${OUT}/21-desktop-underwrite.png` }); log("21-desktop-underwrite");
await dp.screenshot({ path: "public/screenshots/desktop-1.png" });
await browser.close();
