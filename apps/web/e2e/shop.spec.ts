import { test, expect, type Page } from "@playwright/test";

/** Tunggu layout selesai hydrate di client (nav Login/Logout hanya muncul setelah $effect jalan). */
async function waitForHydration(page: Page) {
  const nav = page.locator("header nav");
  await expect(
    nav.getByRole("link", { name: "Login" }).or(nav.getByRole("button", { name: "Logout" }))
  ).toBeVisible();
}

test.describe("Maranatha E-Shop E2E", () => {
  test("home dan halaman produk menampilkan kartu produk (SSR)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Maranatha", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Produk Terbaru" })).toBeVisible();
    await expect(page.locator('a[href^="/products/"]')).toHaveCount(4);

    await waitForHydration(page);
    await page.getByRole("link", { name: "Lihat Produk" }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(page.getByRole("heading", { name: "Semua Produk" })).toBeVisible();
    const productCards = page.locator('a[href^="/products/"]');
    expect(await productCards.count()).toBeGreaterThanOrEqual(8);
  });

  test("tambah ke cart, badge bertambah, dan qty tersimpan setelah reload", async ({ page }) => {
    await page.goto("/products");
    await waitForHydration(page);
    await page.locator('a[href^="/products/"]').first().click();
    await expect(page).toHaveURL(/\/products\/\d+$/);

    await expect(page.getByLabel("Jumlah")).toBeVisible();
    await page.getByLabel("Jumlah").fill("2");
    await page.getByRole("button", { name: "Tambah ke Cart" }).click();

    const badge = page.getByTestId("cart-badge");
    await expect(badge).toHaveText("2");

    // Reload halaman -> data cart di localStorage tetap bertahan
    await page.reload();
    await expect(page.getByTestId("cart-badge")).toHaveText("2");

    await waitForHydration(page);
    await page.getByRole("link", { name: /Cart/ }).click();
    await expect(page).toHaveURL(/\/cart$/);
    await expect(page.getByRole("link", { name: "Lanjut ke Checkout" })).toBeVisible();
  });

  test("checkout order lalu admin approve sampai status menjadi paid", async ({ page }) => {
    // 1. Tambah produk ke cart
    await page.goto("/products");
    await waitForHydration(page);
    await page.locator('a[href^="/products/"]').first().click();
    await expect(page).toHaveURL(/\/products\/\d+$/);
    await page.getByRole("button", { name: "Tambah ke Cart" }).click();
    await expect(page.getByTestId("cart-badge")).toHaveText("1");

    // 2. Checkout
    await page.goto("/cart");
    await waitForHydration(page);
    await page.getByRole("link", { name: "Lanjut ke Checkout" }).click();
    await expect(page).toHaveURL(/\/checkout$/);

    await page.getByLabel("Nama").fill("Budi Playwright");
    await page.getByLabel("Email").fill("budi.e2e@example.com");
    await page.getByLabel("Telepon").fill("081234567890");
    await page.getByLabel("Alamat Pengiriman").fill("Jl. Melati No. 10, Bandung");
    await page.getByRole("button", { name: "Buat Pesanan" }).click();

    // 3. Redirect ke /order/:code -> pending + instruksi transfer
    await expect(page).toHaveURL(/\/order\/ORD-[A-Z0-9]{8}$/);
    const match = page.url().match(/\/order\/(ORD-[A-Z0-9]{8})$/);
    expect(match).not.toBeNull();
    const orderCode = match![1]!;

    await expect(page.getByRole("heading", { name: `Pesanan ${orderCode}` })).toBeVisible();
    await expect(page.getByText("Menunggu Pembayaran")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Instruksi Pembayaran" })).toBeVisible();

    // 4. Login admin dan approve order tersebut
    await page.goto("/admin");
    await waitForHydration(page);
    await page.getByLabel("Password Admin").fill(process.env.ADMIN_PASSWORD ?? "admin123");
    await page.getByRole("button", { name: "Masuk" }).click();

    const orderCard = page.locator("div.p-4", { hasText: orderCode });
    await expect(orderCard).toBeVisible();
    await orderCard.getByRole("button", { name: "Approve" }).click();
    await expect(orderCard).toBeHidden();

    // 5. Buka kembali halaman order -> status sudah paid
    await page.goto(`/order/${orderCode}`);
    await expect(page.getByText("Sudah Dibayar")).toBeVisible();
    await expect(page.getByText(/Pembayaran diterima/)).toBeVisible();
  });

  test("register member, logout, lalu login kembali", async ({ page }) => {
    const uniqueEmail = `member-${Date.now()}@test.dev`;

    // Register
    await page.goto("/register");
    await waitForHydration(page);
    await page.getByLabel("Nama").fill("User E2E");
    await page.getByLabel("Email").fill(uniqueEmail);
    await page.getByLabel(/Password/).fill("rahasia123");
    await page.getByRole("button", { name: "Daftar" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("User E2E")).toBeVisible();
    await expect(page.getByRole("button", { name: "Logout" })).toBeVisible();

    // Logout
    await page.getByRole("button", { name: "Logout" }).click();
    await expect(page.getByRole("link", { name: "Login" })).toBeVisible();
    await expect(page.getByText("User E2E")).toBeHidden();

    // Login ulang dengan akun yang baru dibuat
    await page.getByRole("link", { name: "Login" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email").fill(uniqueEmail);
    await page.getByLabel("Password").fill("rahasia123");
    await page.getByRole("button", { name: "Login" }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("User E2E")).toBeVisible();
  });
});