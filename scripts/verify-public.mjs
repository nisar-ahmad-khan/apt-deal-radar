// Verifies a public share URL: gated page -> login form. Handles a tunnel's "Enter site" interstitial.
import { chromium } from 'playwright-core';
const U = process.argv[2];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' });
await p.goto(U + '/app', { waitUntil: 'networkidle' });
const enter = p.getByRole('button', { name: /Enter site/i });
if (await enter.count()) { console.log('tunnel interstitial shown -> Enter site'); await p.screenshot({ path: 'screenshots/v1.1/30-public-link-interstitial.png' }); await enter.click(); await p.waitForTimeout(4000); if (!/login/.test(p.url())) await p.goto(U + '/app', { waitUntil: 'networkidle' }); }
await p.waitForSelector('input[placeholder="YW-XXXX-XXXX"]', { timeout: 20000 });
console.log('final url', p.url(), '| invite field visible');
await p.screenshot({ path: 'screenshots/v1.1/31-public-link-login.png' });
await b.close();
