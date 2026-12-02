import { describe, test, expect } from "bun:test";
import { createS3Presigner } from "../../src/lib/s3";
import type { Env } from "../../src/env";

const baseEnv: Env = {
  adminPassword: "secret-admin",
  adminSessionSecret: "test-secret",
  shippingFlatFee: 15000,
  bankName: "BCA",
  bankAccountNumber: "1234567890",
  bankAccountHolder: "PT Test",
  s3Bucket: "maranatha",
  s3Region: "us-east-1",
  s3Endpoint: "http://localhost:9000",
  s3PublicBaseUrl: "http://localhost:9000/maranatha",
  awsAccessKeyId: "minioadmin",
  awsSecretAccessKey: "minioadmin",
};

describe("createS3Presigner", () => {
  test("menerima image/jpeg, image/png, dan image/webp dengan key products/<uuid>-<nama>", async () => {
    const presigner = createS3Presigner(baseEnv);
    const cases = [
      { filename: "produk.jpg", contentType: "image/jpeg" },
      { filename: "kaos.png", contentType: "image/png" },
      { filename: "banner.webp", contentType: "image/webp" },
    ];

    for (const input of cases) {
      const res = await presigner.createPresignedUpload(input);
      expect(res.uploadUrl).toContain("http://localhost:9000/maranatha");
      expect(res.publicUrl).toMatch(
        new RegExp(`^http://localhost:9000/maranatha/products/[a-f0-9-]{36}-${input.filename}$`)
      );

      const policy = Buffer.from(res.fields.Policy ?? "", "base64").toString();
      expect(policy).toContain("content-length-range");
      expect(policy).toContain(input.contentType);
      expect(policy).toMatch(new RegExp(`products/[a-f0-9-]{36}-${input.filename}`));
    }
  });

  test("menolak content-type selain gambar yang diizinkan (INVALID_CONTENT_TYPE)", async () => {
    const presigner = createS3Presigner(baseEnv);
    const invalidTypes = ["text/html", "application/pdf", "image/gif", "image/svg+xml", ""];

    for (const contentType of invalidTypes) {
      await expect(
        presigner.createPresignedUpload({ filename: "file.bin", contentType })
      ).rejects.toThrow("INVALID_CONTENT_TYPE");
    }
  });

  test("menghasilkan key unik pada pemanggilan berulang dan mendukung env tanpa s3Endpoint", async () => {
    const presigner = createS3Presigner({ ...baseEnv, s3Endpoint: undefined });
    const a = await presigner.createPresignedUpload({ filename: "sama.png", contentType: "image/png" });
    const b = await presigner.createPresignedUpload({ filename: "sama.png", contentType: "image/png" });

    expect(a.publicUrl).not.toBe(b.publicUrl);
    expect(a.uploadUrl).toContain("amazonaws.com");
  });
});