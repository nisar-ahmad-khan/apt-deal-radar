import { getStore } from "@/lib/db";
import { buildSetupPrompt, publicBaseUrl } from "@/lib/grok";
import { json, withUser } from "@/lib/http";
export const dynamic = "force-dynamic";

async function payload(uid: string, req: Request, token: string) {
  const u = await getStore().getUser(uid);
  const base = publicBaseUrl(req.headers);
  return {
    connected: !!u.grokConnectedAt,
    connectedAt: u.grokConnectedAt ?? null,
    lastSeenAt: u.grokLastSeenAt ?? null,
    webhookUrl: `${base}/api/distressed`,
    pingUrl: `${base}/api/grok/ping`,
    temporaryUrl: /pinggy|localhost|127\.0\.0\.1/.test(base),
    setupPrompt: buildSetupPrompt(base, token),
  };
}
export const GET = withUser(async (uid: string, req: Request) => json(await payload(uid, req, await getStore().getGrokToken(uid))));
/** { action: "rotate" } → new token (old setup message stops working). */
export const POST = withUser(async (uid: string, req: Request) => {
  const body = await req.json().catch(() => ({}));
  const token = await getStore().getGrokToken(uid, body?.action === "rotate");
  return json(await payload(uid, req, token));
});
