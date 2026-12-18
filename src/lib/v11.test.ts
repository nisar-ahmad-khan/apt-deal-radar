import { describe, it, expect } from "vitest";
import { withUnits, withAvgRent, avgRent, totalUnits, verdict, withAskingPrice } from "./dealEdit";
import { signSession, verifySession, isValidInvite, normalizeEmail } from "./session";
import { exampleDeal } from "@/data/exampleDeal";
import { analyze } from "./underwriting";
import { grokBotUrl, GROK_BOT_LINKS } from "@/config/links";

describe("deal edits (simplified form)", () => {
  it("avg rent rescales the mix", () => {
    const d = exampleDeal();
    expect(avgRent(d)).toBe(1450);
    const e = withAvgRent(d, 1600);
    expect(Math.abs(avgRent(e) - 1600)).toBeLessThan(1);
    expect(e.unitMix[1].rent).toBeGreaterThan(e.unitMix[0].rent);
  });
  it("unit count rescales mix and per-unit expenses", () => {
    const d = exampleDeal();
    const e = withUnits(d, 37);
    expect(totalUnits(e)).toBe(37);
    expect(e.expenses.insurance).toBe(Math.round(d.expenses.insurance * 37 / 24));
    expect(withUnits(d, 24)).toBe(d);
  });
  it("asking price drags purchase price only when they were equal", () => {
    const d = exampleDeal();
    expect(withAskingPrice(d, 3_000_000).purchasePrice).toBe(3_000_000);
    expect(withAskingPrice({ ...d, purchasePrice: 3_200_000 }, 3_000_000).purchasePrice).toBe(3_200_000);
  });
  it("verdict fails the example at asking and passes at a low price", () => {
    const d = exampleDeal();
    const v = verdict(d, analyze(d));
    expect(v.label).toBe("FAIL");
    expect(v.reasons[0]).toContain("IRR");
    const cheap = { ...d, purchasePrice: 2_600_000 };
    expect(verdict(cheap, analyze(cheap)).label).toBe("PASS");
  });
});

describe("session + invites", () => {
  const secret = "test-secret-0123456789";
  it("signs and verifies; rejects tampering, wrong secret and expiry", async () => {
    const t = await signSession({ email: "a@b.com", name: "A" }, secret);
    expect((await verifySession(t, secret))?.email).toBe("a@b.com");
    expect(await verifySession(t, "other-secret-0123456789")).toBeNull();
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ email: "evil@x.com", name: "E", iat: 0, exp: 9e9 })).toString("base64url");
    expect(await verifySession(`${forged}.${sig}`, secret)).toBeNull();
    expect(await verifySession(`${body}.x${sig.slice(1)}`, secret)).toBeNull();
    expect(await verifySession(t, secret, Date.now() + 31 * 86400_000)).toBeNull();
    expect(await verifySession(undefined, secret)).toBeNull();
  });
  it("invite codes from env, case-insensitive", () => {
    process.env.INVITE_CODES = "YW-AAAA-1111, yw-bbbb-2222";
    expect(isValidInvite("yw-aaaa-1111")).toBe(true);
    expect(isValidInvite(" YW-BBBB-2222 ")).toBe(true);
    expect(isValidInvite("YW-CCCC-3333")).toBe(false);
    expect(isValidInvite("")).toBe(false);
    delete process.env.INVITE_CODES;
    expect(isValidInvite("YW-AAAA-1111")).toBe(false);
  });
  it("normalizes email", () => {
    expect(normalizeEmail("  Ray@Example.COM ")).toBe("ray@example.com");
    expect(normalizeEmail("nope")).toBeNull();
  });
});

describe("grok bot link", () => {
  it("picks the store by device", () => {
    expect(grokBotUrl("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(GROK_BOT_LINKS.ios);
    expect(grokBotUrl("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe(GROK_BOT_LINKS.android);
    expect(grokBotUrl("Mozilla/5.0 (Windows NT 10.0)")).toBe(GROK_BOT_LINKS.desktop);
  });
});
