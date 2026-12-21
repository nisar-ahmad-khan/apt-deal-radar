# YieldWren — MVP v1.1

**Non-developers: start with [LAUNCH-GUIDE.md](LAUNCH-GUIDE.md).** App-store wrapping: [MOBILE.md](MOBILE.md).

AI-assisted apartment underwriting for Florida investors: a ~$99/mo alternative to enterprise CRE data platforms, wired to the **Wren** court-docket bot for distressed multifamily (pre-foreclosure, foreclosure, REO).

Next.js 15 (App Router, TypeScript) + Tailwind v4 · installable PWA · local JSON store (Supabase-ready) · pure, unit-tested underwriting engine.

> Not investment advice. All defaults are editable assumptions; bundled market/comps/distressed data is **sample/example** data and labeled as such in the UI.

## Quick start

```bash
npm install
cp .env.example .env.local     # set INVITE_CODES + SESSION_SECRET to sign in
npm run dev                    # http://localhost:3000
# production
npm run build && npm start
# tests (underwriting math, comps, FL DOR loader, construction, distressed feed, memo)
npm test
# screenshots (needs a running server + Chrome/Chromium)
BASE_URL=http://localhost:3000 npm run screenshots
BASE_URL=http://localhost:3210 INVITE_CODE=<one code> node scripts/screenshots-v11.mjs   # v1.1 mobile set
# temporary public share link (Pinggy free, reconnects hourly; current URL -> /workspace/aptapp-share-url.txt)
nohup setsid scripts/share-tunnel.sh &
node scripts/verify-public.mjs <public-url>   # checks gated page -> login form
```

On first run `data/db.json` is created and seeded with clearly labeled EXAMPLE comps and EXAMPLE distressed leads. Delete the file to reset.

## What's in v1

| Area | Status |
|---|---|
| Underwriting form (unit mix, rents, other income, vacancy, FL-default expenses, financing, value-add, refi, exit, targets) | ✅ |
| Outputs: NOI, going-in & stabilized cap, yield on cost, CoC, DSCR, debt yield, breakeven occupancy, 5-yr pro forma, IRR, equity multiple, refi cash-out, sale | ✅ `src/lib/underwriting.ts` |
| Loan sizing by down payment / LTV / DSCR (tightest wins) | ✅ |
| Max offer solver (IRR target + optional CoC target + DSCR, taxes re-assessed at each candidate price) | ✅ |
| Stress tests: rents −10%, rate +1%, insurance +30%, FL tax reassessment at county millage, all combined | ✅ |
| Market panel: HUD FMR (HUD_API_TOKEN), Census ACS B25064 (CENSUS_API_KEY), FRED DGS10 + MORTGAGE30US (keyless public CSV or FRED_API_KEY), optional RentCast — source + date on every number, sample fallback labeled | ✅ |
| Sales comps: manual entry, CSV upload, Florida DOR NAL/SDF loader, $/unit, $/sf, implied cap, subject valuation | ✅ |
| New-construction / replacement-cost estimator (garden, mid-rise) vs asking | ✅ |
| AI deal memo via OpenAI-compatible API (default xAI), deterministic template fallback, per-request token + cost tracking | ✅ |
| Distressed tab + `POST /api/distressed` Wren webhook (shared secret) + CSV/JSON upload + "Underwrite this" prefill | ✅ |
| Saved deal pipeline with statuses | ✅ |
| Credits meter (plans from `src/pricing.json`) + Stripe Checkout (REST, no SDK) + signed Stripe webhook | ✅ (stub when unset) |
| Landing/pricing, PWA manifest, icons, service worker | ✅ |
| Invite-only login: code + name + email → HMAC-signed `yw_session` cookie (30 days, httpOnly); middleware gates every page (→ `/login?next=`) and API (401) except `/`, `/login`, auth routes, Stripe webhook and Wren `POST /api/distressed` (own secret); deals/usage keyed by email | ✅ v1.1 `src/lib/session.ts`, `src/middleware.ts` |
| Full-screen onboarding tour (5 screens, arrow button, dots, Skip, "Connect with Grok Bot"), shown once per user, replay from menu or Plan & settings | ✅ v1.1 `src/components/Onboarding.tsx` |
| Key-numbers-first results (Verdict, Max Offer, Cap, CoC, DSCR, 5-yr IRR) + collapsible detail sections; short form + "Advanced assumptions"; same treatment on Comps/Market/Distressed/Plan; mobile bottom tab bar, 44px+ targets | ✅ v1.1 |
| App-store readiness: PWA manifest w/ screenshots, Capacitor config, PWABuilder steps | ✅ v1.1 `MOBILE.md` |

## v1.2 — Grok Bot connect, distressed searches, alerts

- **Connect Grok Bot** (`/app/grok`): each user gets a private token (`ywg_…`). "Copy setup message" copies a prompt the
  user pastes into their own Grok Bot. It holds their webhook (`POST /api/distressed`, `Authorization: Bearer ywg_…`),
  ping URL (`POST /api/grok/ping`), and the JSON lead format. Status turns **Connected** at the first ping or lead.
  "Make a new private key" revokes the old one. We never drive Grok Bot ourselves; the user's own bot does the work.
- **Saved searches** (`/api/searches`): counties/cities, units, price, year built, lead types, how often
  (**Only when I tap Refresh** by default, or once a week). Each search has **Send to Grok Bot**: phone share sheet plus
  clipboard, then it opens Grok Bot. Grok Bot has no public "open with prompt" deep link, so this is copy and paste.
- **Search now in app** (`/api/searches/[id]/run`): one xAI Responses API call with the `web_search` tool. Leads without a
  public source link are dropped. With no `LLM_API_KEY` it returns leads clearly labeled **EXAMPLE**. On demand only.
- **Leads**: plain-English headline, big status badge (Pre-foreclosure / Auction scheduled / Sold), 3 numbers (owed, est.
  value, auction date), details dropdown, and one tap to **Underwrite this deal**. Leads are private per user. The shared
  Wren feed (`WREN_WEBHOOK_SECRET`) is still supported.
- **Alerts**: new leads are matched server-side against saved searches (area + buy box, no AI calls; `src/lib/notify.ts`).
  That fills the in-app bell, plus a phone/browser notification when the user allowed it. Opening Distressed shows a
  "N new leads since your last visit" banner and asks **Check for new leads?** (Refresh / Not now).
- **Auto-alerts (Pro/Team only)**: a toggle per search. `GET|POST /api/alerts/run` (secret `CRON_SECRET`) checks due searches
  at most once a day (`vercel.json` cron at 11:00 UTC). Free/Scout users see a locked toggle with "Upgrade to Pro".
- **App Store items**: `/privacy`, `/terms`, and in-app **Delete my account** (`DELETE /api/account`).

## Environment variables

See `.env.example`. Only `INVITE_CODES` and `SESSION_SECRET` are needed to sign in.

| Var | Purpose |
|---|---|
| `INVITE_CODES` | Comma-separated invite codes (case-insensitive). Remove a code to stop new sign-ins with it. |
| `SESSION_SECRET` | ≥32 random chars; signs session cookies. **Required in production** (dev has a fallback). Rotate to sign everyone out. |
| `INSECURE_COOKIES` | Set to `1` only to test a production build over plain http (drops the `Secure` flag). |
| `NEXT_PUBLIC_GROK_BOT_URL` | Override the onboarding "Connect with Grok Bot" link. Default: device-aware official links in `src/config/links.ts`. |
| `LLM_API_KEY`, `LLM_BASE_URL` (default `https://api.x.ai/v1`), `LLM_MODEL` (default `grok-4.3`) | AI memo. Any OpenAI-compatible `/chat/completions` endpoint works. |
| `LLM_PRICE_IN_PER_M`, `LLM_PRICE_OUT_PER_M` | $/1M tokens for cost tracking (default 1.25 / 2.50). |
| `HUD_API_TOKEN` | HUD USER FMR API (free registration). Falls back to SAMPLE FMRs for Sarasota/Manatee/Hillsborough/Pinellas. |
| `CENSUS_API_KEY` | Census ACS. As of Nov 2026 the API redirects keyless requests from many hosts, so get the free key. Falls back to SAMPLE. |
| `FRED_API_KEY` | Optional. Without it the app reads FRED's public `fredgraph.csv` (live, no key). |
| `RENTCAST_API_KEY` | Optional paid rent data by ZIP. |
| `WREN_WEBHOOK_SECRET` | Required to enable `POST /api/distressed`. |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` (+ `_SCOUT`, `_TEAM`), `STRIPE_WEBHOOK_SECRET`, `APP_URL` | Subscription checkout. Unset → checkout returns a stub and a "demo: activate locally" link. |
| `DB_PATH` | JSON store location (default `./data/db.json`). |

## Brand

All branding lives in **`src/brand.json`** (name, tagline, colors) + `public/` icons, and plans/credits in **`src/pricing.json`**. `npm run brand` re-syncs them from `/workspace/aptapp-brand` (or `BRAND_DIR`). Rebuild after changing.

## Wren webhook spec

`POST /api/distressed`

Auth (either):
- `Authorization: Bearer <WREN_WEBHOOK_SECRET>`
- `X-Wren-Secret: <WREN_WEBHOOK_SECRET>`

Body (≤ 5 MB): a JSON array of records, `{"deals":[...]}`, a single record object, or CSV text (header row, same field names).

| Field | Type | Required | Notes |
|---|---|---|---|
| `property_name` | string | | defaults to address |
| `address` | string | ✅ | include city + ZIP |
| `county` | string | | e.g. `Sarasota` |
| `units` | int | | |
| `case_number` | string | ✅ | upsert key together with `county` |
| `case_type` | enum | ✅ | `pre-foreclosure` \| `foreclosure` \| `REO` (also accepts `lis pendens`, `final judgment`, `bank owned`) |
| `filing_date` | date | | ISO `YYYY-MM-DD` preferred |
| `lender` | string | | plaintiff / servicer |
| `amount_owed` | number | | `$` and commas allowed |
| `source_url` | url | | docket link |

camelCase keys (`caseNumber`, `amountOwed`, …) are accepted too.

Responses:
- `200 {"received":2,"added":1,"updated":1,"rejected":[]}`
- `422` when nothing valid: `rejected: [{"index":0,"error":"case_number is required"}]`
- `401` bad secret · `503` webhook disabled (no secret configured) · `413` too large

Example:
```bash
curl -X POST https://your-app.vercel.app/api/distressed \
  -H "Authorization: Bearer $WREN_WEBHOOK_SECRET" \
  -H "Content-Type: application/json" \
  -d @public/samples/distressed-example.json
```

Other endpoints: `GET /api/distressed`, `DELETE /api/distressed/:id`, `POST /api/distressed/upload` (in-app upload), `GET /api/market?county=sarasota&zip=34232`, `POST /api/memo`, `GET /api/usage`, `GET|POST /api/deals`, `GET|PATCH|DELETE /api/deals/:id`, `GET|POST|DELETE /api/comps`, `POST /api/checkout`, `POST /api/stripe/webhook`.

## Comps import formats

- **Generic CSV**: `name,address,city,county,sale_date,price,units,sf,year_built,noi,cap_rate,source` (template: `public/samples/comps-example.csv`).
- **Florida DOR NAL/SDF** (free from the Florida Department of Revenue Property Tax Data Portal): auto-detected by `DOR_UC` / `SALE_PRC*` / `CO_NO` headers. Keeps use codes `003` (MF 10+) and `008` (MF <10), qualified sales (`QUAL_CD` 01/02), both sale slots, optional "sales since" year. Sample: `public/samples/fl-dor-nal-example.csv`.

## Deploy to Vercel

1. Push this folder to a Git repo and import it in Vercel (framework: Next.js, defaults are fine).
2. Add env vars from `.env.example` in Project → Settings → Environment Variables (at minimum `INVITE_CODES`, `SESSION_SECRET`, `WREN_WEBHOOK_SECRET`; add `LLM_API_KEY`, `HUD_API_TOKEN`, `CENSUS_API_KEY`, Stripe keys as you get them).
3. **Storage:** Vercel's filesystem is ephemeral/read-only, so the JSON store is for local/demo only. Before real users, implement `Store` (`src/lib/db.ts`) on Supabase (tables: `users`, `deals`, `comps`, `distressed`, `usage` — same shapes as the TS interfaces) and swap `getStore()`. For a quick demo deploy you can set `DB_PATH=/tmp/db.json` (resets on cold start).
4. Stripe: create Products/Prices ($49 Scout, $99 Pro, $249 Team), set `STRIPE_PRICE_ID*`, add a webhook to `https://<app>/api/stripe/webhook` for `checkout.session.completed`, set `STRIPE_WEBHOOK_SECRET`.
5. Point Wren at `https://<app>/api/distressed` with the shared secret.

## Moving to Supabase (next iteration)

- Implement the `Store` interface with `@supabase/supabase-js`; keep the route handlers unchanged.
- Replace the invite-code login (`src/lib/session.ts`, `src/lib/auth.ts → getSessionUser()`) with Supabase Auth (magic link); keep `requireUserId()` as the single call site, and enforce row-level security on `user_id` (today = normalized email).
- Credits: `usage` rows already carry `prompt_tokens`, `completion_tokens`, `cost_usd`, `period` — sum per period for the meter, add a `credit_grants` table for packs.

## Project layout

```
src/lib/underwriting.ts   pure math (tested)      src/lib/comps.ts       comps + FL DOR loader
src/lib/construction.ts   replacement cost        src/lib/distressed.ts  Wren feed schema/validation
src/lib/memo.ts / llm.ts  prompt, template, LLM   src/lib/market.ts      HUD / ACS / FRED / RentCast
src/lib/db.ts             Store interface + JSON  src/lib/plans.ts       plans & credits (pricing.json)
src/data/*                FL counties/millage, example deal, SAMPLE market data
public/samples/*          example CSV/JSON files   scripts/               brand sync, screenshots
```

<!-- Updated via xbpanel account -->
