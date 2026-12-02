import { describe, test, expect } from "bun:test";
import { Hono } from "hono";
import {
  MEMBER_COOKIE,
  memberToken,
  memberIdFromCookie,
  setMemberCookie,
  clearMemberCookie,
} from "../../src/lib/member-session";
import type { Env } from "../../src/env";

const fakeEnv: Env = {
  adminPassword: "secret-admin",
  adminSessionSecret: "member-secret-key",
  shippingFlatFee: 15000,
  bankName: "BCA",
  bankAccountNumber: "1234567890",
  bankAccountHolder: "PT Test",
  s3Bucket: "maranatha",
  s3Region: "us-east-1",
  s3PublicBaseUrl: "http://localhost:9000/maranatha",
  awsAccessKeyId: "test",
  awsSecretAccessKey: "test",
};

describe("memberToken", () => {
  test("konsisten untuk secret dan memberId yang sama", () => {
    const t1 = memberToken("secret-a", 7);
    const t2 = memberToken("secret-a", 7);
    expect(t1).toBe(t2);
    expect(t1).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("berbeda jika memberId atau secret berbeda", () => {
    expect(memberToken("secret-a", 1)).not.toBe(memberToken("secret-a", 2));
    expect(memberToken("secret-a", 1)).not.toBe(memberToken("secret-b", 1));
  });
});

describe("memberIdFromCookie", () => {
  function createApp() {
    const app = new Hono();
    app.get("/me", (c) => c.json({ memberId: memberIdFromCookie(c, fakeEnv) }));
    return app;
  }

  test("mengembalikan memberId yang benar untuk cookie valid", async () => {
    const app = createApp();
    for (const id of [1, 42, 10000]) {
      const token = memberToken(fakeEnv.adminSessionSecret, id);
      const res = await app.request("/me", {
        headers: { cookie: `${MEMBER_COOKIE}=${token}` },
      });
      expect(await res.json()).toEqual({ memberId: id });
    }
  });

  test("mengembalikan null jika tidak ada cookie atau cookie salah", async () => {
    const app = createApp();

    const noCookie = await app.request("/me");
    expect(await noCookie.json()).toEqual({ memberId: null });

    const invalidToken = await app.request("/me", {
      headers: { cookie: `${MEMBER_COOKIE}=asal-asalan` },
    });
    expect(await invalidToken.json()).toEqual({ memberId: null });

    const wrongSecret = await app.request("/me", {
      headers: { cookie: `${MEMBER_COOKIE}=${memberToken("secret-lain", 1)}` },
    });
    expect(await wrongSecret.json()).toEqual({ memberId: null });
  });

  test("mengembalikan null untuk id di luar rentang 1..10000", async () => {
    const app = createApp();
    for (const outOfRangeId of [0, 10001]) {
      const token = memberToken(fakeEnv.adminSessionSecret, outOfRangeId);
      const res = await app.request("/me", {
        headers: { cookie: `${MEMBER_COOKIE}=${token}` },
      });
      expect(await res.json()).toEqual({ memberId: null });
    }
  });
});

describe("setMemberCookie & clearMemberCookie", () => {
  test("mengatur dan menghapus cookie member_session", async () => {
    const app = new Hono();
    app.post("/set", (c) => {
      setMemberCookie(c, fakeEnv, 15);
      return c.json({ ok: true });
    });
    app.post("/clear", (c) => {
      clearMemberCookie(c);
      return c.json({ ok: true });
    });

    const setRes = await app.request("/set", { method: "POST" });
    const setHeader = setRes.headers.get("set-cookie") ?? "";
    expect(setHeader).toContain(`${MEMBER_COOKIE}=${memberToken(fakeEnv.adminSessionSecret, 15)}`);
    expect(setHeader.toLowerCase()).toContain("httponly");
    expect(setHeader).toContain("SameSite=Lax");

    const clearRes = await app.request("/clear", { method: "POST" });
    const clearHeader = clearRes.headers.get("set-cookie") ?? "";
    expect(clearHeader).toContain(`${MEMBER_COOKIE}=;`);
    expect(clearHeader.toLowerCase()).toContain("max-age=0");
  });
});