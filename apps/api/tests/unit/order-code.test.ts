import { describe, test, expect } from "bun:test";
import { generateOrderCode } from "../../src/lib/order-code";

describe("generateOrderCode", () => {
  test("format ORD- + 8 karakter tanpa I, O, 0, 1 (500 sampel)", () => {
    for (let i = 0; i < 500; i++) {
      const code = generateOrderCode();
      expect(code).toHaveLength(12);
      expect(code).toMatch(/^ORD-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
      expect(code.slice(4)).not.toMatch(/[IO01]/);
    }
  });

  test("menghasilkan kode acak yang bervariasi", () => {
    const samples = new Set<string>();
    for (let i = 0; i < 200; i++) {
      samples.add(generateOrderCode());
    }
    expect(samples.size).toBeGreaterThan(190);
  });
});