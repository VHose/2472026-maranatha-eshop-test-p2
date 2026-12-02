import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { envFromProcess } from "../../src/env";

const REQUIRED_KEYS = [
  "ADMIN_PASSWORD",
  "ADMIN_SESSION_SECRET",
  "BANK_NAME",
  "BANK_ACCOUNT_NUMBER",
  "BANK_ACCOUNT_HOLDER",
  "S3_BUCKET",
  "S3_PUBLIC_BASE_URL",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
] as const;

const VALID_ENV: Record<string, string> = {
  ADMIN_PASSWORD: "admin123",
  ADMIN_SESSION_SECRET: "secret-panjang",
  SHIPPING_FLAT_FEE: "15000",
  BANK_NAME: "BCA",
  BANK_ACCOUNT_NUMBER: "1234567890",
  BANK_ACCOUNT_HOLDER: "PT Maranatha",
  S3_BUCKET: "maranatha",
  S3_REGION: "ap-southeast-1",
  S3_ENDPOINT: "http://localhost:9000",
  S3_PUBLIC_BASE_URL: "http://localhost:9000/maranatha",
  S3_ACCESS_KEY_ID: "minioadmin",
  S3_SECRET_ACCESS_KEY: "minioadmin",
};

let snapshot: Record<string, string | undefined>;

beforeEach(() => {
  snapshot = { ...process.env };
  Object.assign(process.env, VALID_ENV);
});

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in snapshot)) {
      delete process.env[key];
    }
  }
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("envFromProcess", () => {
  test("mengembalikan objek Env valid saat semua variabel lengkap", () => {
    const env = envFromProcess();
    expect(env).toEqual({
      adminPassword: "admin123",
      adminSessionSecret: "secret-panjang",
      shippingFlatFee: 15000,
      bankName: "BCA",
      bankAccountNumber: "1234567890",
      bankAccountHolder: "PT Maranatha",
      s3Bucket: "maranatha",
      s3Region: "ap-southeast-1",
      s3Endpoint: "http://localhost:9000",
      s3PublicBaseUrl: "http://localhost:9000/maranatha",
      awsAccessKeyId: "minioadmin",
      awsSecretAccessKey: "minioadmin",
    });
  });

  test("memakai nilai default untuk variabel opsional saat tidak diset", () => {
    delete process.env.SHIPPING_FLAT_FEE;
    delete process.env.S3_REGION;
    delete process.env.S3_ENDPOINT;

    const env = envFromProcess();
    expect(env.shippingFlatFee).toBe(0);
    expect(env.s3Region).toBe("us-east-1");
    expect(env.s3Endpoint).toBeUndefined();
  });

  test("melempar error 'env <KEY> is required' jika ada variabel wajib yang hilang", () => {
    for (const key of REQUIRED_KEYS) {
      Object.assign(process.env, VALID_ENV);
      delete process.env[key];
      expect(() => envFromProcess()).toThrow(`env ${key} is required`);
    }
  });

  test("melempar error jika variabel wajib bernilai string kosong", () => {
    process.env.ADMIN_PASSWORD = "";
    expect(() => envFromProcess()).toThrow("env ADMIN_PASSWORD is required");
  });
});