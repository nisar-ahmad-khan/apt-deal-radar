# Wrapping YieldWren for the App Store and Google Play

YieldWren is a server-rendered Next.js app (API routes, auth, database), so the native apps are thin
wrappers that load the **deployed** web app. Two supported paths; neither needs code changes.

## Option A — PWABuilder (fastest, no Mac needed for Android)
1. Deploy the web app (see LAUNCH-GUIDE.md) to an https URL, e.g. `https://app.yieldwren.com`.
2. Go to https://www.pwabuilder.com, paste the URL, click **Start**. The manifest (`/manifest.webmanifest`),
   icons (192/512 + maskable) and service worker (`/sw.js`) are already in place.
3. **Android:** choose *Package for stores → Android* → download the `.aab` + signing key. PWABuilder also
   gives you `assetlinks.json`; put it at `public/.well-known/assetlinks.json`, redeploy (removes the browser bar).
4. **iOS:** choose *iOS* → download the Xcode project → open on a Mac → set your Team → Archive → upload.

## Option B — Capacitor (already configured in this repo)
Config: `capacitor.config.json` (appId `com.yieldwren.app`, `server.url` = your deployed URL), offline page in `mobile-shell/`.
```bash
# 1) set server.url in capacitor.config.json to your real https URL
npx cap add android        # creates ./android (needs Android Studio to build)
npx cap add ios            # creates ./ios     (needs a Mac + Xcode)
npx cap sync
npx cap open android       # Build → Generate Signed Bundle (.aab) → upload to Play Console
npx cap open ios           # Product → Archive → Distribute → App Store Connect
```
Icons/splash: `npx @capacitor/assets generate --iconBackgroundColor '#0F2A44'` using `public/icon.png` (1024×1024).

## Push notifications (v1.2)
- **Today (web/PWA):** the bell shows in-app alerts. When a user taps "Turn on phone alerts", the browser Notification API
  shows a system notification for new matching leads while the app is open. Installed iOS home-screen web apps
  (iOS 16.4+) and Android support this.
- **Native store apps (next step):** add `@capacitor/push-notifications` (`npm i @capacitor/push-notifications && npx cap sync`),
  turn on the Push capability in Xcode (APNs key from your Apple account), add `google-services.json` (Firebase) for
  Android, save each device token on the server, and send a push from where `ingestLeads()` creates notifications
  (`src/lib/db.ts`). Matching is already server-side, so only the delivery step is new.

## Required store items (done in v1.2)
- Privacy policy URL: `https://YOURDOMAIN/privacy`. Terms: `https://YOURDOMAIN/terms`. Both are public pages.
- In-app account deletion (Apple 5.1.1(v)): Plan & settings → Account & settings → **Delete my account**.
- Support URL/email: support@yieldwren.com. Set up that mailbox or change it in `/privacy` and `/terms`.
- Apple App Privacy form: data collected = name, email, user content (deals/searches), usage data. No tracking. Not sold.
- Screenshots: `screenshots/v1.1/` and `screenshots/v1.2/` (iPhone 390×844 @2x = 780×1688; Apple wants 6.7"/6.9"
  screenshots at 1290×2796. Re-shoot at that size before you submit).

## Store review tips
- Apple guideline 4.2 (minimum functionality): a pure website wrapper can be rejected. Make sure the app shows
  real native value: installable home-screen app, offline page, push/alerts (planned), and that reviewers can sign in —
  **give Apple a working invite code + test email in App Review notes**.
- Apple 3.1.1: digital subscriptions sold *inside* the iOS app must use In-App Purchase. Simplest v1: don't show
  the Subscribe buttons in the iOS app (users subscribe on the web), or add IAP later.
- Google Play (new personal accounts): closed test with **12+ testers for 14 days** before production.
- Both stores need a privacy policy URL, support URL, screenshots (use `screenshots/v1.2/`), and an age rating.
- Include the "not investment advice" disclaimer in the store description.
