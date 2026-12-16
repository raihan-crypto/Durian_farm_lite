# System Architecture

> **Status**: `VERIFIED` (Disinkronkan dari audit baseline `durian-farm-api` @ `e1cd11c` pada `2026-11-25`)

## Daftar Dokumen

- [`SYSTEM_ARCHITECTURE.md`](./SYSTEM_ARCHITECTURE.md) — Arsitektur sistem aktual end-to-end (`durian-farm-api`), 4 permukaan akses, caching, queue/scheduler, penyimpanan media, dan integrasi Weather/IoT.
- **Provider cuaca target BMKG**: [`../design/BMKG_WEATHER_API_SPEC.md`](../design/BMKG_WEATHER_API_SPEC.md). Runtime menurut laporan terakhir masih menggunakan Google Weather API; migrasi kode ke BMKG belum diterapkan. Koordinat Desa yang sudah ada tetap dipertahankan untuk peta, tetapi bukan input cuaca BMKG. [`../design/GOOGLE_WEATHER_API_SPEC.md`](../design/GOOGLE_WEATHER_API_SPEC.md) adalah catatan historis yang sudah superseded.
- [`CROSS_REPO_DEPENDENCIES.md`](./CROSS_REPO_DEPENDENCIES.md) — Peta ketergantungan lintas repository dalam ekosistem Durian Farm.

## Baseline Terverifikasi (`durian-farm-api` @ `e1cd11c`)

- **Backend**: Laravel `v13.43.0`, PHP `8.3.14`, Filament `v5.11.4`, Laravel Sanctum `v4.5.0`, Endroid QR Code `6.0.9`, Custom Eloquent RBAC.
- **Database**: MariaDB (driver Laravel `mysql`), 45 tabel (37 domain + 8 framework/Sanctum) across 50 migrations.
- **Mobile**: Flutter + SQLite offline-first (saat ini masih berada di `durian-farm-api/mobile/`).
- **Laporan Audit**: [`../development/PHASE_2_BASELINE_AUDIT_REPORT.md`](../development/PHASE_2_BASELINE_AUDIT_REPORT.md).
