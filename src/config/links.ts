/**
 * External links in ONE place. Official Grok Bot listings (verified Nov 2026):
 *  - App Store:   https://apps.apple.com/us/app/grok-bot/id6794501026
 *  - Google Play: https://play.google.com/store/apps/details?id=ai.x.grok.bot
 *  - Desktop:     https://cursor.com/download/bot
 * Set NEXT_PUBLIC_GROK_BOT_URL to force a single link for every device.
 */
export const GROK_BOT_LINKS = {
  ios: "https://apps.apple.com/us/app/grok-bot/id6794501026",
  android: "https://play.google.com/store/apps/details?id=ai.x.grok.bot",
  desktop: "https://cursor.com/download/bot",
};

export function grokBotUrl(userAgent: string = typeof navigator !== "undefined" ? navigator.userAgent : ""): string {
  const forced = process.env.NEXT_PUBLIC_GROK_BOT_URL;
  if (forced) return forced;
  if (/iPhone|iPad|iPod|Macintosh.*Mobile/i.test(userAgent)) return GROK_BOT_LINKS.ios;
  if (/Android/i.test(userAgent)) return GROK_BOT_LINKS.android;
  return GROK_BOT_LINKS.desktop;
}
