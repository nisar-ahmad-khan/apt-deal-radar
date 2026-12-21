# YieldWren: Developer Notes

Short orientation for the developer who will "button up" the app. Read LAUNCH-GUIDE.md (owner-facing, plain English) and MOBILE.md (store wrappers) too. README.md has the webhook spec and Vercel/Supabase notes.

## What it is
YieldWren: "Underwrite any apartment deal in minutes, and see the distressed ones first." A PWA for multifamily investors (Florida focus): underwriting engine, AI memo, comps, market data, a Distressed (pre-foreclosure/foreclosure) lead feed, and a per-user "Connect Grok Bot" flow where the user's own Grok Bot posts leads back to a personal webhook. Plans: Free trial (3 memos), Scout $49, Pro $99, Team $249 (src/pricing.json).

## Stack
- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4. PWA (public/sw.js, src/app/manifest.ts).
- Persistence: single local JSON file (src/lib/db.ts, default data/db.json) behind a `Store` interface.
- Auth: sign up at /signup with name + email + password; sign in at /login with email + password. Passwords are scrypt-hashed in users.password_hash (src/lib/password.ts, src/app/api/auth/*). Session = signed HS256 cookie (src/lib/session.ts, src/middleware.ts). No email verification or password reset yet.
- Tests: Vitest (4 files, 58 tests). Mobile wrapper config: Capacitor (capacitor.config.json, mobile-shell/).
- Node 20+ (developed on Node 24).

## Run locally
```bash
npm ci
cp .env.example .env.local      # set at least SESSION_SECRET
npm run dev                     # http://localhost:3000
# production build
npm run build && npx next start -p 3210
```
Create an account at /signup, then sign in at /login. Behind plain http in a production build, set INSECURE_COOKIES=1 (the session cookie is Secure otherwise).

## Tests
`npm test` (vitest run). Expect 58 passing: underwriting math, comps/FL DOR loader, construction, distressed feed parsing, memo, session/passwords, Grok search validation, notifications, plans.

## Environment variables
See .env.example (all blank). Required: SESSION_SECRET. Everything else is optional and degrades gracefully (below).

## What is mocked / EXAMPLE data without keys
| Variable | When blank |
|---|---|
| LLM_API_KEY (xAI, OpenAI-compatible) | /api/memo returns a built-in template memo (model "template", no tokens). "Search now in app" (/api/searches/[id]/run) returns clearly-labelled EXAMPLE leads (EXAMPLE- case numbers, origin "sample"), not real cases. /api/alerts/run does nothing ("auto-alerts rely on Grok Bot pushes only"). |
| STRIPE_SECRET_KEY / STRIPE_PRICE_ID* | /api/checkout returns a stub message, no charge. Account page shows "demo: activate without paying" and /api/plan POST switches plans freely (demo only; returns 403 once STRIPE_SECRET_KEY is set). |
| STRIPE_WEBHOOK_SECRET | /api/stripe/webhook ignores events. When set it verifies Stripe-Signature (HMAC-SHA256, 5 min tolerance) and sets the plan on checkout.session.completed only. |
| CRON_SECRET | /api/alerts/run is only callable with "Authorization: Bearer $CRON_SECRET"; with none set it is effectively locked (401). vercel.json schedules it daily (0 11 * * *). |
| WREN_WEBHOOK_SECRET | Shared-feed POST to /api/distressed returns 401. Per-user Grok Bot tokens (ywg_...) still work. |
| HUD_API_TOKEN / CENSUS_API_KEY / FRED_API_KEY / RENTCAST_API_KEY | Market panel falls back to bundled SAMPLE market data (src/data/sampleMarket.ts). |
| Seeded sample data | New stores are seeded with sample comps and distressed leads (src/data/samples.ts) so screens are not empty. |

## Verified working (smoke-tested 2026-12-15 over the public tunnel)
Login API, session cookie, /api/me, deals save/list, memo (template) saved to a deal, saved search + run (EXAMPLE leads), notifications, Grok connect page/token/ping, per-user webhook ingest (bad token 401), usage/market/comps, /privacy, /terms, manifest, and 401 on unauthenticated APIs.

## Known gaps to button up
1. **Database.** Local JSON file, single process, wiped on Vercel (ephemeral FS). Implement `Store` (src/lib/db.ts) on Supabase/Postgres and swap getStore(). Tables per README: users, deals, comps, distressed, usage (+ saved searches, notifications, grok tokens, credit_grants). Today user id = normalized email.
2. **Permanent host.** Currently shared via a free Pinggy tunnel (scripts/share-tunnel.sh) whose URL changes about hourly. Deploy to Vercel (vercel.json has the daily cron), set APP_URL to the permanent https domain (each user's Grok Bot setup message embeds it; users must re-copy it after the move). The in-memory login rate limit (src/app/api/auth/login/route.ts) does not work across serverless instances and trusts x-forwarded-for; move it to a shared store.
3. **Auth follow-ups.** Email verification and password reset (needs an email sender), or move to Supabase Auth, keeping requireUserId() as the single call site (src/lib/auth.ts). Enforce RLS on user_id.
4. **Stripe billing.** Create the $49/$99/$249 prices, set STRIPE_* vars, add the webhook (checkout.session.completed). Not yet handled: subscription updates/cancellations/failed payments, customer portal, credit packs, removal of the demo plan switcher.
5. **Support mailbox.** support@yieldwren.com is listed in /privacy and /terms and MOBILE.md but no mailbox exists. Also have a lawyer review /privacy and /terms (plain-English drafts).
6. **App Store / Google Play.** Capacitor config points at https://app.yieldwren.com (placeholder, set the real URL). Needs Apple/Google developer accounts, native push (@capacitor/push-notifications, APNs/Firebase, device tokens stored server-side, send from ingestLeads()), and 6.7"/6.9" store screenshots (1290x2796; current ones are 780x1688). Apple guideline 4.2 (minimum functionality) risk: see MOBILE.md.
7. **Live lead data.** Real leads currently depend on the user's own Grok Bot posting to the webhook, or on LLM_API_KEY enabling in-app xAI search. No licensed court/records feed is integrated. (Policy: licensed APIs and public records only, no scraping of CoStar/LoopNet/Apartments.com.)
8. **Notifications.** Web only: in-app bell plus the browser Notification API while the app is open. No email/SMS/native push.

## Product rules to preserve
- No credit wording anywhere in the YieldWren / Distressed / Grok Bot screens. Users pay one of 3 monthly tiers; searches and refreshes are never charged or deducted.
- Distressed searches run only on demand ("Check for new leads?" Refresh / Not now). Default frequency "Only when I tap Refresh", optional "Once a week". No daily frequency.
- Auto-alerts for new filings are Pro/Team only (Free and Scout see a locked toggle with "Upgrade to Pro").
- UI stays short, scannable, key numbers first, details in dropdowns.

## Secrets
None are in this repo. data/db.json, .env.local, node_modules and .next are excluded. Generate your own SESSION_SECRET, WREN_WEBHOOK_SECRET and CRON_SECRET (e.g. `openssl rand -hex 32`).
