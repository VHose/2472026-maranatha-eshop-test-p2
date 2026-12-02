# TASK_FOR_YOU — Tugas Latihan

Panduan tugas lanjutan untuk memperdalam proyek ini: test lengkap sesuai **piramida testing**, **CI/CD**, dan **dokumentasi test**. Kerjakan berurutan; tiap tugas membangun di atas yang sebelumnya.

> Semua file test API ada di `apps/api/tests/` (framework `bun:test`). Web (`apps/web`) **belum punya test sama sekali** — itu bagian dari tugasmu.

## Cara Mengerjakan & Mengumpulkan

1. **Fork repo ini** ke akun GitHub kalian, lalu kerjakan di fork kalian sendiri (jangan push ke repo utama).
2. Lengkapi **unit test lengkap** sesuai tugas 1a di atas (dan bagian lain sesuai arahan dosen/asisten).
3. Format pengumpulan (kirim sesuai instruksi kelas):

   ```
   <NIM> - <nama repo> (harus public)
   ```

   Contoh: `10522001 - toko-online-testing (harus public)`

4. Repo fork **wajib public** dan berisi riwayat commit kalian — repo tanpa commit progres akan dianggap salin-tempel.

---

## 1. Test Lengkap Sesuai Piramida

Piramida testing: banyak **unit test** (cepat, isolasi penuh), sedang **integration test**, sedikit **E2E test**.

```
        /\        E2E      — 1–2 skenario utama (smoke)
       /  \       Integration — API + DB nyata (sudah ada, lengkapi)
      /____\      Unit       — fungsi murni & lib (tambahkan, paling banyak)
```

### 1a. Unit test — `apps/api/tests/unit/`

Target: kode yang **tidak butuh database**. Saat ini semuanya belum punya test unit:

- [X] `src/lib/order-code.ts` — format `ORD-` + 8 karakter, tanpa `I/O/0/1`, deterministik-nya tidak bisa diuji (pakai `crypto`), jadi uji bentuk & alphabet via regex + loop banyak sampel
- [X] `src/lib/auth.ts` — `adminToken` stabil untuk secret sama, beda untuk secret beda; `adminPasswordMatches` benar/salah, resisten terhadap length mismatch
- [X] `src/lib/member-session.ts` — `memberToken(secret, id)` konsisten; `memberIdFromCookie` mengembalikan id yang benar / `null` untuk cookie salah
- [X] `src/lib/s3.ts` — `createS3Presigner` via mock/manual: tolak content-type bukan gambar (`INVALID_CONTENT_TYPE`), key berbentuk `products/<uuid>-<nama>`
- [X] `src/env.ts` — env lengkap → objek `Env` valid; ada yang hilang → throw `env <KEY> is required`
- [X] `packages/shared` — `createOrderSchema`: email invalid, qty > 99, address < 10 karakter, field harga dari client ikut di-strip

Konvensi: satu file per modul (`tests/unit/order-code.test.ts`, dst.), tidak boleh menyentuh DB atau jaringan; jangan impor `src/index.ts` (butuh env).

### 1b. Integration test — `apps/api/tests/`

Sudah ada 8 file (~42 test) yang memakai MySQL nyata di port `3308` via `tests/setup.ts` (`setupTestDb`, `resetToSeed`, `teardownTestDb`). Lengkapi celahnya:

- [ ] `orders.ts`: kode order unik — collisi → retry (sulit dipicu alami; uji jalur `ER_DUP_ENTRY` dengan insert manual kode duplikat lalu assert retry path lewat generasi kode, atau extract helper agar bisa diuji)
- [ ] `orders.ts`: order dari member login → `memberId` tersimpan; order guest → `memberId` null
- [ ] `admin-products.ts`: update produk → tampil di list publik dengan nilai baru; arsip → hilang dari publik (sebagian sudah ada, pastikan menyeluruh)
- [ ] Edge: qty `99` diterima, `100` ditolak; `productId` negatif/nol → `VALIDATION`
- [ ] Kasus `createdAt`/`paidAt` ISO string di response

Aturan main: **tetap pakai pola yang ada** — `buildApp({ pool, env, uploads })` + `app.request(...)`, `resetToSeed()` untuk isolasi, token dipalsukan via `adminToken`/`memberToken` + konstanta cookie. Jangan buat pola kedua.

### 1c. Component/E2E test web — `apps/web` (baru)

Web belum punya test. Buat dengan **Playwright**:

- [ ] `bunx playwright install` + `apps/web/playwright.config.ts` (`webServer`: jalankan `bun run dev`, baseURL `http://localhost:5173`)
- [ ] `apps/web/e2e/` — skenario minimal (klik, tidak assert internal):
  - home & halaman produk menampilkan kartu produk (SSR)
  - tambah ke cart → badge bertambah → qty tersimpan setelah reload (localStorage)
  - checkout order → redirect ke `/order/:code` → status `pending` + instruksi transfer
  - login admin → approve order → halaman order menampilkan `paid`
  - register member → login → logout

Playwright butuh api+web+mysql jalan; di CI nanti dinyalakan sebagai service (lihat tugas 2).

### 1d. Definisi selesai

- [ ] `cd apps/api && bun test` hijau (unit + integration)
- [ ] `bunx playwright test` hijau di `apps/web`
- [ ] `bun run check --filter web` (svelte-check) tanpa error
- [ ] Waktu total suite unit+integration < 30 detik (kalau lambat, kurangi `resetToSeed` yang dipanggil berlebihan)

---

## 2. CI/CD (GitHub Actions)

Buat `.github/workflows/ci.yml`. Trigger: `push` ke `main` + semua `pull_request`.

### 2a. Lint/typecheck + unit + integration (API)

```yaml
jobs:
  api:
    runs-on: ubuntu-latest
    services:
      mysql-test:
        image: mysql:8
        env: { MYSQL_ROOT_PASSWORD: root, MYSQL_DATABASE: maranatha_test }
        ports: ["3308:3306"]
        options: >-
          --health-cmd "mysqladmin ping" --health-interval 3s --health-retries 20
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v2
      - run: bun install
      - run: cd apps/api && bun test
```

- [ ] Tambahkan step typecheck: `bunx tsc --noEmit -p apps/api` (belum ada script-nya — tambahkan `typecheck` di `apps/api/package.json` dan root)
- [ ] Job yang sama juga jalankan `bun run check --filter web` (svelte-check) atau pisah job `web`
- [ ] Cache: `actions/setup-bun` + cache `~/.bun/install/cache`

### 2b. E2E Playwright (job terpisah)

- [ ] Job `e2e`: nyalakan mysql (service), jalankan `bun run db:migrate && db:seed`, jalankan `bun run dev` di background (atau pakai `webServer` config Playwright), `bunx playwright test`
- [ ] Upload artifact screenshot/trace saat gagal (`actions/upload-artifact`, `if: failure()`)

### 2c. CD (opsional, tingkat lanjut)

- [ ] Build & push image Docker ke GHCR saat push ke `main`: build `apps/api/Dockerfile` dan `apps/web/Dockerfile` (tag: `sha` + `latest`)
- [ ] (Jika ada server) deploy via SSH atau dokumentasikan `docker compose --profile deploy up -d` sebagai langkah manual
- [ ] Badge status CI di README

### Definisi selesai

- [ ] PR apa pun memicu CI hijau tanpa setup manual
- [ ] CI gagal jelas (langkah mana yang merah) dan cepat (< 5 menit total)

---

## 3. Dokumentasi Terkait Test

Buat `docs/testing.md` (Bahasa Indonesia, konsisten dengan repo):

- [ ] **Peta test**: tabel file test → apa yang diuji → jenis (unit/integration/E2E) → kebutuhan (DB? jaringan?)
- [ ] **Cara menjalankan**: per jenis (`bun test`, filter file, `bunx playwright test`), prasyarat (`docker compose up -d mysql-test`), variabel env yang relevan (`DATABASE_URL_TEST`, port `3308`)
- [ ] **Cara menulis test baru**: pola `buildApp` + `app.request`, `resetToSeed`, forging token — salin contoh dari `tests/admin-auth.test.ts`; pola Playwright dari `apps/web/e2e/`
- [ ] **Konvensi penamaan & struktur**: `tests/unit/*.test.ts` vs `tests/*.test.ts`, `*.spec.ts` untuk Playwright
- [ ] **Kontrak error**: daftar kode error (`VALIDATION`, `OUT_OF_STOCK`, dst.) + bentuk `{ error: "CODE" }` yang harus di-assert persis
- [ ] **Pemecahan masalah umum**: `ER_ACCESS_DENIED`, migrasi tidak ditemukan (jalankan dari `apps/api`), port 3308 bentrok, test flaky
- [ ] Tautkan `docs/testing.md` dari README dan `AGENTS.md`

### Definisi selesai

- [ ] Mahasiswa baru bisa menjalankan & menambah test hanya dengan membaca `docs/testing.md` tanpa bertanya
- [ ] Tidak ada informasi yang bertentangan dengan perilaku kode aktual (verifikasi setiap klaim dengan test yang berjalan)

---

## Urutan Pengerjaan yang Disarankan

1. Tugas 3 lebih dulu untuk yang ingin dokumentasi: tulis `docs/testing.md` dari kondisi saat ini
2. Tugas 1a (unit) → 1b (integration) → 1c (E2E web)
3. Tugas 2 (CI) — jalankan pipeline pertama kali setelah suite stabil
