# Laporan Otomatisasi & Cakupan E2E Web Durian Farm

Tanggal eksekusi: 14 Desember 2026  
Hasil suite terakhir: **22 passed / 0 failed** (`npm run test:e2e`, durasi ~1,5 menit, `npm run typecheck` lolos).

## 1. Isolasi Lingkungan Pengujian

Suite berjalan sepenuhnya terpisah dari database dev/produksi (`durian_farm_db`):
- **Database khusus pengujian**: SQLite disposable di `.e2e-tmp/e2e_testing.sqlite` (diabaikan git), di-reset total (`migrate:fresh` + fixture deterministik) pada `globalSetup` sebelum setiap eksekusi melalui `e2e/support/seed-e2e-fixtures.php` dengan safety guard yang menolak berjalan di luar `.e2e-tmp/e2e_testing.sqlite`.
- **Server terpisah**: backend Laravel pengujian di `http://127.0.0.1:8011` (`APP_ENV=testing`, `CACHE_STORE=array`, `BCRYPT_ROUNDS=4`) dan Vite khusus E2E di `http://127.0.0.1:5174`.
- **Akun uji**: `e2e.admin@durianfarm.test` (`super_admin`), `e2e.petani.a@durianfarm.test` (`petani`), dan `e2e.petani.b@durianfarm.test` (`petani`, isolasi lintas pemilik) memakai password uji dari env `E2E_TEST_PASSWORD`.

## 2. Daftar Spec & Skenario Terotomatisasi

| File Spec | Cakupan ID | Status |
|---|---|---|
| `e2e/landing-and-login.spec.ts` | Smoke beranda, navigasi login, audit Axe | `covered` (2/2 lulus) |
| `e2e/auth-and-public.spec.ts` | `PUB-01..02`, `AUTH-01..10`, `WEB-AUTH-01..05` | `covered` (6/6 lulus) |
| `e2e/petani-workspace.spec.ts` | `PET-01..14`, `WEB-PET-01..08`, `10..14`, `16..19`, `20..24` | `covered` (6/6 lulus; lihat catatan parsial di bawah) |
| `e2e/admin-workspace.spec.ts` | `ADM-01..15`, `WEB-ADM-01..12` | `covered` (5/5 lulus; lihat catatan parsial di bawah) |
| `e2e/cross-cutting-errors-and-a11y.spec.ts` | `UI-01..04`, `ERR-01..04`, `WEB-CROSS-01..04` | `covered` (3/3 lulus) |

## 3. Perbaikan Aksesibilitas yang Ditemukan & Diselesaikan

Selama pengujian Axe otomatis, ditemukan pelanggaran serius **WCAG 2.5.3 (`label-content-name-mismatch`)** pada 6 file dan semuanya sudah diperbaiki:
1. `src/pages/LoginPage.tsx` — menyelaraskan `aria-label` tombol toggle sandi (`"Lihat kata sandi"` / `"Tutup kata sandi"`).
2. `src/pages/RegisterPage.tsx` — menyelaraskan `aria-label` tombol toggle sandi (`"Lihat kata sandi"` / `"Tutup kata sandi"`).
3. `src/components/PetaniSharedCards.tsx` — menghapus `aria-label` berlebih pada `.petani-garden-card-btn` agar nama aksesibel mengikuti teks terlihat.
4. `src/components/PetaniTreesDashboard.tsx` — menghapus `aria-label` berlebih pada `.petani-tree-card-btn` dan `.petani-activity-row-btn`.
5. `src/components/PetaniGardenDashboard.tsx` — menghapus `aria-label` berlebih pada `.petani-tree-card-btn`.
6. `src/components/PetaniDashboardView.tsx` — menghapus `aria-label` berlebih pada `.petani-activity-row-btn`.

## 4. Temuan UI/Produk yang Perlu Tindak Lanjut

1. **Sidebar `Kebun Aktif` stale setelah hapus kebun**: saat `Kebun C Kosong E2E` dihapus dari halaman detail kebun, daftar kebun di `main` terbarui dengan benar, tetapi blok konteks `Kebun Aktif` di sidebar masih menyimpan nama & tautan kebun yang sudah dihapus hingga pengguna membuka kebun lain.
2. **KPI `Revenue bruto` di Dashboard Petani**: meskipun fixture memiliki transaksi `HarvestSale` berstatus `confirmed` (`Rp 1.500.000`, tampil pada Detail Kebun → Panen → Penjualan), kartu KPI `Revenue bruto` di Dashboard Petani menampilkan `"Belum tersedia"`.

## 5. Skenario yang Belum Sepenuhnya Diotomatisasi / Menunggu Keputusan Produk

Sesuai aturan pelaporan `TEST_SCENARIOS.md`, item berikut **tidak** diklaim lulus penuh:
- **`WEB-PET-15` (Foto pohon — upload multipart, validasi tipe/ukuran, retry putus jaringan, hapus foto)**: `not yet automated` (belum dibuat tes unggah binary file).
- **`WEB-PET-23` bagian ekspor CSV & sanitasi formula (`=`, `+`, `-`, `@`)**: `partially covered` (laporan & agregat sudah diuji; verifikasi isi file CSV terunduh & formula injection belum diotomatisasi).
- **`WEB-PET-09` (Relasi multi-pemilik kebun & validasi total persentase >100%)**: `not yet automated`.
- **`WEB-ADM-07` operasi massal QR (nonaktifkan/regenerasi batch & pagination)**: `partially covered` (buat QR tunggal + tautan halaman publik `/t/{token}` sudah lulus; operasi massal multi-item belum diotomatisasi).
- **`WEB-PET-05` catatan izin operasi pada kebun berlokasi belum lengkap**: `requires product decision` (tercatat belum diputuskan dalam PRD).
- **`WEB-ADM-02` butir 7 (aturan penolakan blok — soft-delete vs hard-delete)**: `requires product decision` (menunggu penyelesaian konflik spesifikasi).
