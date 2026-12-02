import { describe, test, expect } from "bun:test";
import { createOrderSchema, adminProductInputSchema } from "shared";

const validOrderInput = {
  customerName: "Budi Santoso",
  customerEmail: "budi@example.com",
  customerPhone: "081234567890",
  shippingAddress: "Jl. Melati No. 10, Bandung",
  items: [{ productId: 1, qty: 2 }],
};

describe("createOrderSchema", () => {
  test("menerima payload valid termasuk batas qty 1 dan 99 serta address 10 karakter", () => {
    const res1 = createOrderSchema.safeParse({
      ...validOrderInput,
      shippingAddress: "1234567890",
      items: [{ productId: 1, qty: 1 }],
    });
    expect(res1.success).toBe(true);

    const res99 = createOrderSchema.safeParse({
      ...validOrderInput,
      items: [{ productId: 1, qty: 99 }],
    });
    expect(res99.success).toBe(true);
  });

  test("menolak email invalid", () => {
    for (const customerEmail of ["budi", "budi@", "@example.com", ""]) {
      const res = createOrderSchema.safeParse({ ...validOrderInput, customerEmail });
      expect(res.success).toBe(false);
    }
  });

  test("menolak qty > 99, qty <= 0, dan qty non-integer", () => {
    for (const qty of [0, -1, 100, 1.5]) {
      const res = createOrderSchema.safeParse({
        ...validOrderInput,
        items: [{ productId: 1, qty }],
      });
      expect(res.success).toBe(false);
    }
  });

  test("menolak productId <= 0 atau non-integer", () => {
    for (const productId of [0, -5, 1.2]) {
      const res = createOrderSchema.safeParse({
        ...validOrderInput,
        items: [{ productId, qty: 1 }],
      });
      expect(res.success).toBe(false);
    }
  });

  test("menolak shippingAddress kurang dari 10 karakter", () => {
    const res = createOrderSchema.safeParse({
      ...validOrderInput,
      shippingAddress: "123456789", // 9 karakter
    });
    expect(res.success).toBe(false);
  });

  test("menolak customerName kosong, phone < 6 karakter, dan items kosong", () => {
    expect(createOrderSchema.safeParse({ ...validOrderInput, customerName: "" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderInput, customerPhone: "08123" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...validOrderInput, items: [] }).success).toBe(false);
  });

  test("men-strip field harga yang disusupkan dari client", () => {
    const res = createOrderSchema.safeParse({
      ...validOrderInput,
      subtotal: 0,
      shippingFee: 0,
      total: 1,
      items: [{ productId: 1, qty: 2, unitPrice: 1, lineTotal: 2 }],
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect("subtotal" in res.data).toBe(false);
      expect("shippingFee" in res.data).toBe(false);
      expect("total" in res.data).toBe(false);
      const firstItem = res.data.items[0]!;
      expect("unitPrice" in firstItem).toBe(false);
      expect("lineTotal" in firstItem).toBe(false);
    }
  });
});

describe("adminProductInputSchema", () => {
  test("mengisi default isActive = true dan menolak harga/stok negatif atau URL invalid", () => {
    const valid = adminProductInputSchema.safeParse({
      name: "Kaos Baru",
      description: "Deskripsi singkat",
      price: 50000,
      stock: 10,
      imageUrl: "https://example.com/kaos.png",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.isActive).toBe(true);
    }

    expect(
      adminProductInputSchema.safeParse({
        name: "Kaos",
        description: "",
        price: -100,
        stock: 1,
        imageUrl: "https://example.com/a.png",
      }).success
    ).toBe(false);

    expect(
      adminProductInputSchema.safeParse({
        name: "Kaos",
        description: "",
        price: 1000,
        stock: 1,
        imageUrl: "bukan-url",
      }).success
    ).toBe(false);
  });
});