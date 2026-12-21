/**
 * Site lock: while on, "/" shows the "Building something amazing" page, every other page
 * redirects there, and the API answers 503. On by default; set SITE_LOCKED=0 to open the app.
 * Works in middleware (edge) and server components.
 */
export function siteLocked(): boolean {
  return process.env.SITE_LOCKED !== "0";
}
