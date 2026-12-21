import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SESSION_COOKIE, verifySession, sessionSecret } from "./session";

/** Register + login routes end to end, against a throwaway JSON store. */
let register: (req: Request) => Promise<Response>;
let login: (req: Request) => Promise<Response>;
let getStore: typeof import("./db").getStore;

let ip = 0;
const post = (body: unknown, fixedIp?: string) =>
  new Request("http://localhost/api/auth", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": fixedIp ?? `10.0.0.${++ip}` },
    body: JSON.stringify(body),
  });
const cookieUser = async (res: Response) => {
  const m = (res.headers.get("set-cookie") ?? "").match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
  return m ? verifySession(m[1], sessionSecret()) : null;
};

beforeAll(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yw-auth-"));
  process.env.DB_PATH = path.join(dir, "db.json");
  fs.writeFileSync(process.env.DB_PATH, JSON.stringify({ users: [], deals: [], comps: [], distressed: [], usage: [] }));
  ({ POST: register } = await import("@/app/api/auth/register/route"));
  ({ POST: login } = await import("@/app/api/auth/login/route"));
  ({ getStore } = await import("./db"));
});

describe("auth: sign up with name, email, password; sign in with email, password", () => {
  it("creates an account, signs in, and stores only a hash", async () => {
    const r = await register(post({ name: "  Ray  Demo ", email: "Ray@Example.com", password: "goodpass1" }));
    expect(r.status).toBe(200);
    expect((await cookieUser(r))?.email).toBe("ray@example.com");
    expect((await getStore().getUser("ray@example.com")).name).toBe("Ray Demo");
    const { hash } = await getStore().getPasswordHash("ray@example.com");
    expect(hash).toMatch(/^scrypt\$/);
    expect(fs.readFileSync(process.env.DB_PATH!, "utf8")).not.toContain("goodpass1");

    const ok = await login(post({ email: "ray@example.com", password: "goodpass1" }));
    expect(ok.status).toBe(200);
    expect(await cookieUser(ok)).toMatchObject({ email: "ray@example.com", name: "Ray Demo" });
  });

  it("rejects a wrong password or unknown email with the same message and no cookie", async () => {
    const wrong = await login(post({ email: "ray@example.com", password: "badpass11" }));
    const unknown = await login(post({ email: "nobody@example.com", password: "goodpass1" }));
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect((await wrong.json()).error).toBe((await unknown.json()).error);
    expect(wrong.headers.get("set-cookie")).toBeNull();
  });

  it("refuses a second account on the same email and weak or missing fields", async () => {
    expect((await register(post({ name: "X", email: "ray@example.com", password: "otherpass2" }))).status).toBe(409);
    expect((await register(post({ name: "", email: "a@example.com", password: "goodpass1" }))).status).toBe(400);
    expect((await register(post({ name: "A", email: "not-an-email", password: "goodpass1" }))).status).toBe(400);
    expect((await register(post({ name: "A", email: "a@example.com", password: "short1" }))).status).toBe(400);
    expect((await register(post({ name: "A", email: "a@example.com", password: "lettersonly" }))).status).toBe(400);
    // The 409 did not change Ray's password.
    expect((await login(post({ email: "ray@example.com", password: "goodpass1" }))).status).toBe(200);
  });

  it("an old invite-code account (no password) is told to sign up, then can set one", async () => {
    await getStore().ensureUser("old@example.com", "Old Tester");
    const before = await login(post({ email: "old@example.com", password: "whatever1" }));
    expect(before.status).toBe(401);
    expect((await before.json()).error).toMatch(/Sign up/);
    expect((await register(post({ name: "Old Tester", email: "old@example.com", password: "newpass12" }))).status).toBe(200);
    expect((await login(post({ email: "old@example.com", password: "newpass12" }))).status).toBe(200);
  });

  it("locks out after 10 failed sign-ins from one address", async () => {
    for (let i = 0; i < 10; i++) await login(post({ email: "ray@example.com", password: `nope${i}xyz` }, "9.9.9.9"));
    const blocked = await login(post({ email: "ray@example.com", password: "goodpass1" }, "9.9.9.9"));
    expect(blocked.status).toBe(429);
  });
});
