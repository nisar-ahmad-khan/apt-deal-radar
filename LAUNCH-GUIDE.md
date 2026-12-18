# YieldWren Launch Guide (plain English)

This guide is for someone who doesn't write code. Each step lists roughly what it **costs** and how much **time** it takes.
The steps are in order: (A) share the beta today, (B) a permanent private website, (C) turn on AI memos and payments, (D) the app stores.

> **Your invite codes** are in `/workspace/aptapp-invites.txt` (5 codes). Give **one code per tester**.
> Testers sign in with the code plus their own name and email. Each tester only sees their own deals.

---

## A. Share the beta link now (free, 2 minutes)

1. **Get the current link.** Open `/workspace/aptapp-share-url.txt`. The first line is the `https://…pinggy-free.link` address. **Always re-read this file right before you send it** — the address changes.
   *Cost: free. Time: 1 min.*
2. **Send each tester three things:** the link, one invite code (from `/workspace/aptapp-invites.txt`), and this note:
   "Open the link on your phone. On the first page, which is a Pinggy warning (not the app), tap **Enter site**. Then type your invite code, name and email."
   There is no password to type. The warning page appears once per browser.
   *Cost: free. Time: 1 min per tester.*
3. **Know the limits.** This link is **temporary**:
   - The free Pinggy service expires each link after **about 60 minutes**. A script on the box (`scripts/share-tunnel.sh`) reconnects and health-checks the URL, but the **address usually changes**. If a tester says the link is dead, re-read the file and send the new one.
   - After a **box restart**, XFCE autostart brings the app and the tunnel back (give it about a minute), then re-read the file — a restart almost always means a **new** address. A previous link was left pointing at an old address after a restart and stopped working; the script now throws those away and gets a fresh one.
   - The link only works while the box is on. To start it by hand: `nohup setsid /workspace/aptapp/scripts/share-tunnel.sh &`.
   - Good for a live demo or a quick try. For testers who come and go over several days, do part B (about an hour, $0 to start) — that is the reliable way.

   *Want a link that stays the same, still free?* A free ngrok.com account includes one fixed address (you would give an agent the authtoken). Or deploy to Vercel (part B).

---

## B. Permanent private web launch (about 1–2 hours; $0 to start, ~$12/yr for your own domain)

1. **Make a GitHub account and put the code there.**
   - Go to github.com, then **Sign up** (free), then **New repository**. Name it `yieldwren` and set it to **Private**.
   - Upload the project from `/workspace/aptapp-mvp.zip`, or ask an agent to "push /workspace/aptapp to my private GitHub repo."
   - *Cost: free. Time: 15 min.*
2. **Make a Vercel account and import the repo.**
   - Go to vercel.com and choose **Sign up with GitHub**. Then click **Add New → Project** and pick `yieldwren`. Vercel detects Next.js on its own.
   - *Cost: the Hobby plan is free but only for non-commercial use. Once you charge customers, switch to Pro at about **$20/month**.*
   - *Time: 10 min.*
3. **Add the settings ("Environment Variables") in Vercel.**
   - Go to Project → **Settings → Environment Variables** and add each one:
     - `INVITE_CODES`: your codes separated by commas (copy them from the invites file). Add or remove codes here any time.
     - `SESSION_SECRET`: a long random string, at least 32 characters. Changing it signs everyone out.
     - `WREN_WEBHOOK_SECRET`: the shared secret your Wren court-docket bot sends (it's in the invites file).
     - `APP_URL`: your site address, such as `https://app.yourdomain.com`.
   - Then click **Deploy**.
   - *Cost: free. Time: 10 min.*
4. **Set up a real database (Supabase).**
   - The beta saves data in a file, and **Vercel wipes that file** on every deploy or restart. Fine for a demo, but not for real users.
   - Go to supabase.com, then **New project** (free tier).
   - Then ask a developer or an agent: "swap the JSON `Store` in `src/lib/db.ts` for Supabase, and replace invite-code login with Supabase Auth magic links." The code is already set up for this swap.
   - *Cost: free tier (paid plans start around $25/month when you grow). Time: 1–3 hours of developer or agent work.*
5. **Buy a custom domain (optional but recommended).**
   - Buy something like `yieldwren.com` at Cloudflare Registrar, Namecheap or Porkbun.
   - In Vercel go to **Settings → Domains → Add**, then copy the 1–2 DNS records Vercel shows you into your registrar's site.
   - *Cost: about **$12/year**. Time: 15 min, plus up to an hour for it to start working.*
6. **Invite testers.**
   - Send your domain and one code each.
   - To cut off a tester, delete their code from `INVITE_CODES` and redeploy. Existing sessions last up to 30 days, so to sign everyone out right away, also change `SESSION_SECRET`.
   - *Cost: free. Time: 2 min.*

---

## C. Turn on AI memos and payments

1. **AI memos (xAI / Grok API).**
   - Go to console.x.ai, sign in, and add a payment method. Then go to **API Keys → Create**.
   - In Vercel, add `LLM_API_KEY` set to that key. Leave `LLM_BASE_URL=https://api.x.ai/v1` and `LLM_MODEL=grok-4.3` as they are. Then redeploy.
   - Until you add a key, memos use a free built-in template.
   - *Cost: pay per use, usually **a few cents per memo**. The app tracks tokens and credits for each user. Time: 10 min.*
2. **Payments (Stripe).**
   - Go to stripe.com and create an account (free). Fill in the business and bank details.
   - Go to **Product catalog → Add product**, for example "YieldWren Pro $99/month, recurring". Copy its **Price ID** (it starts with `price_`).
   - In **Developers → API keys**, copy the **Secret key**.
   - In **Developers → Webhooks → Add endpoint**, enter `https://YOURDOMAIN/api/stripe/webhook` and copy the signing secret.
   - In Vercel, add `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` and `STRIPE_WEBHOOK_SECRET`, then redeploy.
   - Test it first in Stripe's **Test mode** with card 4242 4242 4242 4242.
   - *Cost: no monthly fee; about **2.9% + 30¢ per charge**. Time: 30–45 min.*
3. **(Optional) Live market data keys.**
   - Free keys: `HUD_API_TOKEN` (huduser.gov) and `CENSUS_API_KEY` (api.census.gov). Without them the app shows labeled sample numbers.
   - *Cost: free. Time: 10 min.*

---

## D. App Store and Google Play

Do part B first. The phone apps are thin wrappers that open your **live website**. Full technical details are in `MOBILE.md`.

1. **Make the developer accounts.**
   - **Apple Developer Program:** developer.apple.com/programs. Costs **$99/year**. Approval takes 1–2 days (identity check). For a company you need a free D-U-N-S number, which adds about 1–2 weeks.
   - **Google Play Console:** play.google.com/console. Costs **$25 one time**. Google checks your ID, which takes a few days.
2. **Make the app packages. Easiest path: PWABuilder (free, 30 min).**
   - Go to pwabuilder.com, paste your domain and click **Start**. The icons, manifest and offline support are already in place.
   - **Android:** choose *Package for stores → Android* and download the `.aab` file and the signing key. **Keep the key safe forever.**
   - **iOS:** download the Xcode project. You need a Mac (or a hired developer) to build and upload it.
   - *Other path:* Capacitor is already set up in this project (`capacitor.config.json`). See `MOBILE.md`.
3. **Fill in the store listings (about 1–2 hours).**
   - Prepare: app name, short description, screenshots (use `screenshots/v1.2/`), icon (`public/icon.png`), a privacy policy page, a support email or page, and the age rating questionnaire.
4. **Google Play testing rule (14+ days).**
   - New personal developer accounts must run a **closed test with at least 12 testers for 14 days in a row** before going public.
   - Invite your beta testers' Gmail addresses to the closed test early.
5. **Submit for review.** Apple usually takes 1–3 days and Google a few hours to a few days.
6. **Review tips to avoid rejection.**
   - Put a **working invite code and test email** in Apple's "App Review Information" notes. Reviewers must be able to sign in.
   - Apple rejects apps that are "just a website" (guideline 4.2). Mention the home-screen install, offline page and saved pipeline, and show the onboarding.
   - Apple requires In-App Purchase for subscriptions sold *inside* the iPhone app (guideline 3.1.1). The simplest v1 is to have people subscribe on the website and not show the Subscribe button in the iPhone app.
   - Add "Not investment, legal or tax advice" to the store description (the app already shows it).

---

---

## E. Grok Bot connection, alerts and the last human steps (v1.2)

**How a user connects Grok Bot (what testers do):**
1. Open the app, then tap **☰ More → Connect Grok Bot** (it's also on the Distressed screen and in the welcome tour).
2. Tap **iPhone** or **Android** to get Grok Bot, then sign in to it.
3. Back in YieldWren, tap **Copy setup message**, then **Open Grok Bot**, paste and send.
4. Grok Bot checks in, and the screen turns green: **Connected**.
5. Go to **Distressed → + New**, fill in the boxes (counties, units, price, year, lead type), then tap **Save search**.
6. Tap **Send to Grok Bot**. On a phone, pick Grok Bot in the share sheet, or paste. Grok Bot searches the clerk and court
   records and posts the leads back. They appear as cards, and the 🔔 bell lights up.

**Things only you (Raymond) can do:**
| Step | Why | Cost | Time |
|---|---|---|---|
| Permanent web address (part B: GitHub + Vercel + domain) | The setup message holds the web address. The beta Pinggy link changes every hour, so Grok Bot's saved link breaks. Real users need a permanent domain. | $0–20/mo + ~$12/yr | 1–2 h |
| Supabase database (part B4) | Vercel wipes the file database. | free to start | agent work 1–3 h |
| xAI API key → `LLM_API_KEY` (part C1) | Turns on real "Search now in app" and Auto-alerts. Without it those show EXAMPLE leads (in-app) or rely on Grok Bot only (alerts). | pay per use | 10 min |
| `CRON_SECRET` in Vercel | Vercel Cron sends it to `/api/alerts/run` once a day (already in `vercel.json`). Vercel Hobby allows daily crons. | free | 2 min |
| `APP_URL` = your https domain | Makes every user's Grok Bot link use the permanent address. | free | 1 min |
| Stripe keys (part C2) | So Pro/Team (which unlock Auto-alerts) can be bought. | 2.9% + 30¢ | 30–45 min |
| support@ mailbox | Listed in the privacy policy and terms (Apple requires a working support contact). | ~$6/mo or free alias | 10 min |
| Lawyer review of `/privacy` and `/terms` (recommended) | The drafts are plain-English starting points, not legal advice. | varies | — |
| Apple ($99/yr) and Google ($25) accounts, then part D | Store listing. Use `screenshots/v1.2/`. | see D | days |

**After you move to the permanent domain:** every tester needs to copy their setup message again, because the link
inside it changes. If a tester thinks their link leaked, they tap **Make a new private key**.

**Usage control:** nothing searches in the background unless the user turns it on. Grok Bot is told to search only when
asked (or once a week if the user picks that). The app asks "Check for new leads?" when Distressed opens. Auto-alerts
(Pro/Team) check each search at most once a day.

### Cost summary
| Item | Cost |
|---|---|
| Beta link today | Free |
| GitHub, Supabase free tier, Vercel Hobby | Free (Vercel Pro ~$20/mo once commercial) |
| Custom domain | ~$12/year |
| AI memos (xAI) | Pay per use, cents per memo |
| Stripe | 2.9% + 30¢ per charge |
| Apple Developer | $99/year |
| Google Play | $25 one time |
