# Panduan Testing — Maranatha E-Shop

Dokumentasi ini menjelaskan peta lengkap seluruh test, cara menjalankannya di lokal maupun CI, pola penulisan test baru, kontrak error API, serta pemecahan masalah umum.

---

## 1. Peta Test

Seluruh test di repositori mengikuti konsep **piramida testing**: banyak unit test yang cepat & terisolasi, integration test terhadap MySQL nyata, dan E2E test Playwright untuk alur utama pengguna.

| File Test | Apa yang Diuji | Jenis | Kebutuhan |
|---|---|---|---|
| `apps/api/tests/unit/order-code.test.ts` | `generateOrderCode` (`ORD-` + 8 char tanpa `I/O/0/1`, variasi acak) | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/auth.test.ts` | `adminToken`, `adminPasswordMatches` (length mismatch), `requireAdmin`, cookie helpers | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/member-session.test.ts` | `memberToken`, `memberIdFromCookie` (rentang `1..10000`), cookie helpers | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/s3.test.ts` | `createS3Presigner` (MIME whitelist, key `products/<uuid>-<nama>`, `INVALID_CONTENT_TYPE`) | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/env.test.ts` | `envFromProcess` (env lengkap, default opsional, error `env <KEY> is required`) | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/unit/shared.test.ts` | `createOrderSchema` & `adminProductInputSchema` (validasi Zod & strip field harga client) | Unit | Tidak perlu DB / jaringan |
| `apps/api/tests/db.test.ts` | Skema Drizzle, seed 8 produk, idempoten seed, unique `orders.code`, demo member | Integration | MySQL test (`:3308`) |
| `apps/api/tests/products.test.ts` | `GET /api/products`, `GET /api/products/:id`, `GET /health` | Integration | MySQL test (`:3308`) |
| `apps/api/tests/orders.test.ts` | `POST /api/orders`, `GET /api/orders/:code`, total server, member vs guest, retry `ER_DUP_ENTRY`, qty `99`/`100`, `productId <= 0`, ISO `createdAt`/`paidAt` | Integration | MySQL test (`:3308`) |
| `apps/api/tests/member-auth.test.ts` | `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me` | Integration | MySQL test (`:3308`) |
| `apps/api/tests/admin-auth.test.ts` | `POST /api/admin/login`, `/logout`, `GET /api/admin/me`, cookie HMAC | Integration | MySQL test (`:3308`) |
| `apps/api/tests/admin-orders.test.ts` | `GET /api/admin/orders`, `/:id`, `/approve` (kurangi stok & `paidAt`), `/cancel`, ISO timestamps | Integration | MySQL test (`:3308`) |
| `apps/api/tests/admin-products.test.ts` | `GET/POST/PATCH /api/admin/products` (tampil & arsip di publik), `/api/admin/uploads/presign` | Integration | MySQL test (`:3308`) |
| `apps/web/e2e/shop.spec.ts` | SSR katalog (`/` & `/products`), cart + `localStorage` reload, checkout → `/order/:code` → admin approve → `paid`, register/login/logout member | E2E (Playwright) | MySQL dev (`:3306`), API (`:8787`), Web (`:5173`) |

> **File pendukung:**
> - `apps/api/tests/setup.ts`: helper `setupTestDb()`, `getTestPool()`, `resetToSeed()`, `teardownTestDb()`, serta tipe `QueryRow<T>`.
> - `apps/web/playwright.config.ts`: konfigurasi Playwright (`baseURL: http://localhost:5173`, `webServer` otomatis menjalankan `bun run dev` dari root).
> - `scripts/smoke.sh`: smoke test berbasis `curl` + `python3` untuk verifikasi cepat server hidup.

---

## 2. Cara Menjalankan Test

### Prasyarat & Variabel Environment

1. Pastikan Docker berjalan dan salin `.env.example` menjadi `.env` di root repo:
   ```bash
   cp .env.example .env
   bun install
   ```
2. Variabel penting di `.env` (lihat `apps/api/src/env.ts` untuk daftar lengkap yang wajib diisi saat menjalankan API):
   - `DATABASE_URL` (`mysql://root:root@localhost:3306/maranatha`) — dipakai app dev, `db:migrate`, `db:seed`, dan E2E Playwright.
   - `DATABASE_URL_TEST` (`mysql://root:root@localhost:3308/maranatha_test`) — referensi di `.env.example`; khusus suite test API, `TEST_URL` di `apps/api/tests/setup.ts` mengarah ke `mysql://root:root@localhost:3308/maranatha_test`.
   - `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `SHIPPING_FLAT_FEE`, `BANK_*`, `S3_*`, `API_INTERNAL_URL`.

### Menjalankan Unit Test API (Tanpa DB)

```bash
cd apps/api && bun test tests/unit
```

### Menjalankan Seluruh Test API (Unit + Integration)

> **Penting:** Selalu jalankan dari direktori `apps/api` (bukan root), karena `runMigrations()` mencari folder `./drizzle` relatif terhadap direktori kerja saat ini.

```bash
docker compose up -d mysql-test
cd apps/api && bun test
```

### Filter File atau Nama Test Tertentu

```bash
# Satu file
cd apps/api && bun test tests/orders.test.ts

# Filter berdasarkan nama test
cd apps/api && bun test -t "kolisi"
```

### Menjalankan Typecheck (API & Web)

```bash
# Dari root: menjalankan tsc --noEmit (API) + svelte-check (Web)
bun run typecheck

# Atau per workspace (perhatikan posisi flag --filter sebelum nama script di Bun)
bun run --filter api typecheck
bun run --filter web check
```

### Menjalankan E2E Test Web (Playwright)

1. Pastikan MySQL dev hidup, sudah dimigrasi, dan sudah di-seed:
   ```bash
   docker compose up -d mysql
   bun run db:migrate && bun run db:seed
   ```
2. Install browser Chromium (cukup sekali):
   ```bash
   cd apps/web && bunx playwright install chromium
   ```
3. Jalankan Playwright (otomatis menyalakan `bun run dev` jika `:5173` belum berjalan):
   ```bash
   cd apps/web && bunx playwright test
   ```
   Mode interaktif / debug visual:
   ```bash
   cd apps/web && bunx playwright test --ui
   ```

---

## 3. Cara Menulis Test Baru

### Pola Unit Test (`apps/api/tests/unit/*.test.ts`)

- Uji fungsi murni (`order-code.ts`, `auth.ts`, `member-session.ts`, `s3.ts`, `env.ts`, `shared`).
- **Dilarang** mengimpor `./setup`, membuka koneksi MySQL, memanggil jaringan luar, atau mengimpor `src/index.ts`.
- Untuk menguji middleware/cookie Hono tanpa DB, buat instance `new Hono()` mini dan panggil `app.request(...)`.

### Pola Integration Test API (`apps/api/tests/*.test.ts`)

Tetap gunakan pola yang ada di proyek (`buildApp` + `app.request`, `resetToSeed`, dan token palsu via `adminToken`/`memberToken` tanpa perlu round-trip login). Contoh ringkas mengacu pada `apps/api/tests/admin-auth.test.ts`:

```ts
import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { setupTestDb, getTestPool, teardownTestDb } from "./setup";
import { buildApp } from "../src/app";
import { adminToken, ADMIN_COOKIE } from "../src/lib/auth";
import type { Env } from "../src/env";

let pool: ReturnType<typeof getTestPool>;

beforeAll(async () => {
  await setupTestDb();
  pool = getTestPool();
});

afterAll(async () => {
  await teardownTestDb();
});

const env: Env = {
  adminPassword: "secret-admin",
  adminSessionSecret: "test-secret",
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

describe("contoh test terproteksi admin", () => {
  test("menolak tanpa cookie dan mengizinkan dengan cookie valid", async () => {
    const app = buildApp({ pool, env });

    const unauth = await app.request("/api/admin/me");
    expect(unauth.status).toBe(401);
    expect(await unauth.json()).toEqual({ error: "UNAUTHORIZED" });

    const auth = await app.request("/api/admin/me", {
      headers: { cookie: `${ADMIN_COOKIE}=${adminToken(env.adminSessionSecret)}` },
    });
    expect(auth.status).toBe(200);
  });
});
```

- Gunakan `await resetToSeed()` hanya pada kasus yang sensitif terhadap jumlah/keadaan data awal (misal cek jumlah produk seed), agar total waktu eksekusi suite tetap **< 30 detik** (karena `seed()` melakukan hashing password demo).
- Jika melakukan query SQL manual di test, pakai `pool.query<QueryRow<{ ... }>[]>(...)` dari `./setup` agar `bun run typecheck` lulus.

### Pola E2E Test Playwright (`apps/web/e2e/*.spec.ts`)

Mengacu pada `apps/web/e2e/shop.spec.ts`:
- Gunakan locator berbasis peran/label (`getByRole`, `getByLabel`, `getByTestId`), bukan selector CSS rapuh atau assertion internal store.
- Setelah `page.goto(...)` pada halaman SSR SvelteKit, panggil helper `waitForHydration(page)` (menunggu item `Login`/`Logout` muncul di `<header><nav>`) sebelum mengklik tombol atau submit form agar tidak terjadi *hydration race* (klik sebelum listener Svelte terpasang).

---

## 4. Konvensi Penamaan & Struktur

- **Unit test API:** `apps/api/tests/unit/<nama-modul>.test.ts`
- **Integration test API:** `apps/api/tests/<fitur>.test.ts`
- **E2E test Web:** `apps/web/e2e/<alur>.spec.ts`
- **Cookie & token test:** selalu gunakan konstanta `ADMIN_COOKIE` / `MEMBER_COOKIE` dan helper `adminToken` / `memberToken`.
- **Target durasi:** total unit + integration test API `< 30 detik`.

---

## 5. Kontrak Error API (`{ error: "CODE" }`)

Seluruh endpoint error API mengembalikan JSON berbentuk `{ "error": "KODE" }` (khusus `OUT_OF_STOCK` saat checkout menyertakan `items`). Test wajib meng-assert status HTTP dan nilai `error` secara persis:

| HTTP Status | Kode Error | Keterangan & Endpoint |
|---|---|---|
| `400` | `VALIDATION` | Payload JSON tidak valid / gagal skema Zod (`POST /api/orders`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/admin/products`, `PATCH /api/admin/products/:id`, `POST /api/admin/uploads/presign`) |
| `400` | `PRODUCT_UNAVAILABLE` | Produk tidak ditemukan atau `isActive = false` saat checkout (`POST /api/orders`) |
| `400` | `INVALID_CONTENT_TYPE` | `contentType` upload bukan `image/jpeg`, `image/png`, atau `image/webp` (`POST /api/admin/uploads/presign`) |
| `401` | `UNAUTHORIZED` | Cookie `admin_session` atau `member_session` tidak ada / tidak valid (`GET /api/auth/me`, semua `/api/admin/*` terproteksi termasuk `GET /api/admin/me`) |
| `401` | `WRONG_PASSWORD` | Password admin salah (`POST /api/admin/login`) |
| `401` | `WRONG_CREDENTIALS` | Email tidak ditemukan atau password member salah (`POST /api/auth/login`) |
| `404` | `NOT_FOUND` | Produk, order code, atau order ID tidak ditemukan / produk nonaktif (`GET /api/products/:id`, `GET /api/orders/:code`, `GET /api/admin/orders/:id`, `POST /api/admin/orders/:id/approve`, `POST /api/admin/orders/:id/cancel`, `PATCH /api/admin/products/:id`) |
| `409` | `EMAIL_TAKEN` | Email sudah terdaftar saat registrasi member (`POST /api/auth/register`) |
| `409` | `OUT_OF_STOCK` | Stok kurang saat checkout (`POST /api/orders` menyertakan `{ error: "OUT_OF_STOCK", items: [{ productId, available }] }`) atau saat admin approve (`POST /api/admin/orders/:id/approve`) |
| `409` | `INVALID_STATE` | Approve/cancel order yang statusnya bukan `pending` (`POST /api/admin/orders/:id/approve`, `POST /api/admin/orders/:id/cancel`) |
| `500` | `INTERNAL` | Gagal membuat kode order unik setelah 3 kali percobaan retry (`POST /api/orders`) |

---

## 6. Pemecahan Masalah Umum (Troubleshooting)

1. **`Migrasi tidak ditemukan` / `Can't find meta/_journal.json` saat `bun test`**
   - **Penyebab:** Menjalankan `bun run test` dari root repo. `runMigrations()` membaca `./drizzle` relatif terhadap `cwd`.
   - **Solusi:** Masuk ke `apps/api` terlebih dahulu: `cd apps/api && bun test`.
2. **`ER_ACCESS_DENIED_ERROR` atau `ECONNREFUSED 127.0.0.1:3308` / `3306`**
   - **Penyebab:** Container Docker MySQL belum dinyalakan atau belum `healthy`, atau password root berbeda.
   - **Solusi:** Jalankan `docker compose up -d mysql mysql-test`, lalu cek `docker compose ps` hingga berstatus `healthy`.
3. **Port `3308` atau `3306` bentrok**
   - **Penyebab:** Ada service MySQL lokal lain di mesin host yang sudah memakai port `3306` (atau container Docker proyek lain memakai `3308`).
   - **Solusi:** Hentikan service MySQL lokal sementara, atau sesuaikan mapping port di `docker-compose.yml` serta `DATABASE_URL` / `TEST_URL` (jangan commit perubahan lokal jika tidak diperlukan).
4. **Test gagal karena sisa data dari test lain (flaky / jumlah produk tidak 8)**
   - **Penyebab:** File test seperti `admin-products.test.ts` menambah baris baru ke tabel `products`, sehingga test berikutnya yang mengasumsikan kondisi seed murni melihat > 8 produk.
   - **Solusi:** Panggil `await resetToSeed()` di awal test yang memeriksa data seed persis, atau bersihkan baris dummy di blok `finally`.
5. **Playwright gagal mengklik `Tambah ke Cart` atau form `/register` berpindah ke `/register?`**
   - **Penyebab:** Klik/submit terjadi sebelum JavaScript SvelteKit selesai *hydrate* di browser, sehingga submit berjalan sebagai form HTML standar.
   - **Solusi:** Pastikan menunggu hidrasi (`waitForHydration(page)`) sebelum berinteraksi dengan tombol/form di awal kunjungan halaman.
6. **Playwright gagal saat checkout/login di CI atau lokal (`env ... is required` / tabel tidak ada)**
   - **Penyebab:** `.env` belum dibuat di root atau `db:migrate` + `db:seed` belum dijalankan ke database `:3306`.
   - **Solusi:** Pastikan `.env` ada (atau `env:` terisi di workflow CI) dan jalankan `bun run db:migrate && bun run db:seed`.
