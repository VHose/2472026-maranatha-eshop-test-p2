import { describe, test, expect } from "bun:test";
import { Hono } from "hono";
import {
  ADMIN_COOKIE,
  adminToken,
  adminPasswordMatches,
  requireAdmin,
  setAdminCookie,
  clearAdminCookie,
} from "../../src/lib/auth";
import type { Env } from "../../src/env";

const fakeEnv: Env = {
  adminPassword: "secret-admin",
  adminSessionSecret: "super-secret-key",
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

describe("adminToken", () => {
  test("stabil untuk secret yang sama", () => {
    const t1 = adminToken("rahasia-1");
    const t2 = adminToken("rahasia-1");
    expect(t1).toBe(t2);
    expect(t1.length).toBeGreaterThan(0);
    expect(t1).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  test("berbeda untuk secret yang berbeda", () => {
    expect(adminToken("rahasia-1")).not.toBe(adminToken("rahasia-2"));
  });

  test("tetap aman untuk secret string kosong", () => {
    const t = adminToken("");
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("adminPasswordMatches", () => {
  test("mengembalikan true jika password sama persis", () => {
    expect(adminPasswordMatches("admin123", "admin123")).toBe(true);
  });

  test("mengembalikan false jika panjang sama tapi isi berbeda", () => {
    expect(adminPasswordMatches("admin124", "admin123")).toBe(false);
  });

  test("mengembalikan false tanpa error saat panjang berbeda (length mismatch)", () => {
    expect(adminPasswordMatches("admin", "admin123")).toBe(false);
    expect(adminPasswordMatches("admin123456", "admin123")).toBe(false);
    expect(adminPasswordMatches("", "admin123")).toBe(false);
  });

  test("menangani string kosong dan karakter UTF-8 multibyte dengan aman", () => {
    expect(adminPasswordMatches("", "")).toBe(true);
    expect(adminPasswordMatches("kunci-🔐", "kunci-🔐")).toBe(true);
    expect(adminPasswordMatches("kunci-🔑", "kunci-🔐")).toBe(false);
  });
});

describe("requireAdmin & cookie helpers", () => {
  test("menolak request tanpa cookie atau cookie salah dengan 401 UNAUTHORIZED", async () => {
    const app = new Hono();
    app.use("/protected/*", requireAdmin(fakeEnv));
    app.get("/protected/data", (c) => c.json({ ok: true }));

    const resNoCookie = await app.request("/protected/data");
    expect(resNoCookie.status).toBe(401);
    expect(await resNoCookie.json()).toEqual({ error: "UNAUTHORIZED" });

    const resWrongCookie = await app.request("/protected/data", {
      headers: { cookie: `${ADMIN_COOKIE}=token-palsu` },
    });
    expect(resWrongCookie.status).toBe(401);
    expect(await resWrongCookie.json()).toEqual({ error: "UNAUTHORIZED" });
  });

  test("mengizinkan request dengan cookie valid", async () => {
    const app = new Hono();
    app.use("/protected/*", requireAdmin(fakeEnv));
    app.get("/protected/data", (c) => c.json({ ok: true }));

    const validCookie = `${ADMIN_COOKIE}=${adminToken(fakeEnv.adminSessionSecret)}`;
    const res = await app.request("/protected/data", {
      headers: { cookie: validCookie },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  test("setAdminCookie dan clearAdminCookie mengatur header Set-Cookie dengan benar", async () => {
    const app = new Hono();
    app.post("/set", (c) => {
      setAdminCookie(c, fakeEnv);
      return c.json({ ok: true });
    });
    app.post("/clear", (c) => {
      clearAdminCookie(c);
      return c.json({ ok: true });
    });

    const setRes = await app.request("/set", { method: "POST" });
    const setHeader = setRes.headers.get("set-cookie") ?? "";
    expect(setHeader).toContain(`${ADMIN_COOKIE}=${adminToken(fakeEnv.adminSessionSecret)}`);
    expect(setHeader.toLowerCase()).toContain("httponly");
    expect(setHeader).toContain("SameSite=Lax");

    const clearRes = await app.request("/clear", { method: "POST" });
    const clearHeader = clearRes.headers.get("set-cookie") ?? "";
    expect(clearHeader).toContain(`${ADMIN_COOKIE}=;`);
    expect(clearHeader.toLowerCase()).toContain("max-age=0");
  });
});