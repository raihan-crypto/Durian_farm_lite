# Business Rules & Domain Specification

- **Status**: `VERIFIED` (terhadap `durian-farm-api` @ `e1cd11c`)
- **Tanggal Sinkronisasi**: `2026-11-25`
- **Sumber Bukti**: `database/seeders/RbacSeeder.php`, `RoleRedesignSeeder.php`, `app/Services/*.php`, `app/Http/Controllers/Api/V1/*.php`, `config/durian.php`, `app/Filament/Pages/TrashBin.php`, `app/Console/Commands/PruneSoftDeletedRecordsCommand.php`.

> Dokumen ini mencatat perilaku runtime pada tanggal audit, termasuk UUID dan generator kode lama. Rancangan target ID hash/kode Desa saja ada di [`../design/ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md) dan belum berlaku pada runtime.

---

## 1. Aktor & Peran Bisnis (`IMPLEMENTED`)

| Role | Deskripsi Bisnis | Akses Web Admin (`/admin`) | Akses Mobile Sync (`/sync/*`) | Cakupan Data Wilayah | Bukti |
|---|---|---|---|---|---|
| `super_admin` | Super Administrator dengan kendali penuh sistem, audit log, manajemen role/organisasi, dan Trash Bin. | Ya | Ya (bypass) | Seluruh wilayah (`unrestricted`) | `RbacSeeder.php:68-72`, `User.php:142` |
| `admin` | Administrator perkebunan untuk manajemen master data, persetujuan blok, dan operasional lintas kebun. | Ya | Ya (`sync.access`) | Seluruh wilayah (`unrestricted`) | `RbacSeeder.php:75-82`, `User.php:143` |
| `petani` | Pengelola / Pemilik kebun yang mengelola kebun miliknya, pohon, tenaga kerja kebun, aktivitas, panen, dan ekspor laporan. | Ya | Tidak (`sync.access` tidak diberikan) | Kebun milik `ownerProfile` aktif (`garden_owners`) | `RbacSeeder.php:85-106`, `TerritoryScopeService.php:166-173` |
| `tenaga_kerja` | Pekerja lapangan operasional untuk pencatatan pengukuran, aktivitas kebun, panen, dan sinkronisasi mobile offline. | Tidak | Ya (`sync.access`) | Kebun & blok yang ditugaskan aktif (`garden_farmers` + `block_farmers`) | `RbacSeeder.php:109-126`, `TerritoryScopeService.php:176-188` |
| `pemerintah_desa` | Perangkat desa untuk memantau ringkasan wilayah desa dan mengajukan penambahan/penghapusan blok. | Ya | Tidak | Desa pada `users.village_id` beserta seluruh blok & kebunnya | `RbacSeeder.php:129-140`, `TerritoryScopeService.php:154-163` |

> **Backward Compatibility**: Role legacy `owner` (-> `petani`), `farmer` (-> `tenaga_kerja`), dan `plantation_manager` (dihapus oleh `RoleRedesignSeeder.php:86-98`) masih diakomodasi pada `RbacSeeder.php:142-153` dan `User::canAccessPanel()`.

---

## 2. Aturan Bisnis per Domain

### 2.1 Hierarki Wilayah, Penomoran & Anti-Duplikasi (`IMPLEMENTED`)
- **Struktur**: `Village` -> `Block` -> `Garden` -> `Tree`.
- **Format Kode Otomatis** (`app/Services/TerritoryCodeService.php:14-18`, `app/Support/BanyumasRegionData.php`):
  - `village_code`: `[KodeKecamatan].[UrutDesa]` (contoh: `06.05`).
  - `block_code`: `[KodeDesa].[UrutBlok]` 2 digit (contoh: `06.05.01`).
  - `garden_code`: `[UrutKebun]` 2 digit dalam blok (contoh: `02`).
  - `tree_identity_number` (NIK Pohon, `TreeIdentityNumberService.php:15-79`): `[KodeBlok].[KodeKebun]-[KodeVarietas max 4 alfanumerik]-[Urut 4 digit]` (contoh: `06.05.01.02-BWR-0001`).
- **Cascade Update**: Perubahan kode desa memperbarui `block_code` dan `tree_identity_number` di bawahnya (`TerritoryCodeService::cascadeVillage`, lines 96-126).
- **Anti-Duplikasi** (`TerritoryDuplicateGuard.php:15-96`): Nama desa unik per kecamatan, blok unik per desa, kebun unik per blok (case-insensitive, trimmed), termasuk terhadap data soft-deleted di Trash Bin.

### 2.2 Workflow Persetujuan Blok oleh Pemerintah Desa (`IMPLEMENTED`)
- Bukti: `app/Http/Controllers/Api/V1/BlockController.php:76-106, 180-273`.
- Pembuatan blok oleh `pemerintah_desa` menghasilkan `approval_status = 'pending_addition'` dan `requested_by = user.id`.
- Permohonan hapus blok oleh `pemerintah_desa` (syarat: tidak ada kebun) mengubah `approval_status = 'pending_deletion'`.
- `admin` / `super_admin` dapat memanggil `approve` (mengaktifkan `pending_addition` menjadi `approved`, atau men-soft-delete `pending_deletion`) atau `reject` (men-soft-delete `pending_addition`, atau mengembalikan `pending_deletion` menjadi `approved`).
- **Status Notifikasi**: `NOT_IMPLEMENTED` (belum ada notifikasi otomatis untuk pengajuan/persetujuan blok).

### 2.3 Kepemilikan Kebun & Penugasan Tenaga Kerja (`IMPLEMENTED`)
- Satu kebun dapat dimiliki oleh lebih dari satu `Owner` melalui `garden_owners` (`ownership_percentage`, `start_date`, `end_date`) serta diklasifikasikan lewat `gardens.ownership_type` (default `'individual'`).
- Penugasan `Farmer` berlaku pada level kebun (`garden_farmers`) maupun level blok (`block_farmers`). Penugasan dianggap aktif jika `end_date IS NULL OR end_date >= TODAY` (`TerritoryScopeService.php:76-132`).
- Penugasan pada level blok otomatis memberikan akses baca/catat ke seluruh kebun dalam blok tersebut.

### 2.4 Pohon Durian, Pengukuran Historis & Media (`IMPLEMENTED`)
- **Status Pohon** (`2026_11_18_143502_extend_status_enum_on_trees_table.php`): `active`, `inactive`, `unproductive`, `sick`, `monitoring`, `dead`, `removed`.
- **Pengukuran (`tree_measurements`)**: Append-only; wajib mengisi minimal salah satu dari `diameter_cm`, `height_m`, atau `canopy_width_m` (> 0).
- **Foto Polimorfik (`activity_photos`)**: Mendukung 8 `activity_type` (`tree`, `tree_measurement`, `fertilization`, `spraying`, `flowering`, `fruit_development`, `harvest`, `harvest_session`), maks 5 MB (`jpeg`, `jpg`, `png`, `webp`), otomatis di-resize maks `1920px`, dikonversi ke WebP (kualitas 82), dan dibuat thumbnail `300x300` (`PhotoStorageService.php:16-172`).

### 2.5 Aktivitas Perkebunan & Panen (`IMPLEMENTED`)
- **Aktivitas Append-Only** (`config/durian.php:64-85`):
  - Pemupukan (`tabur`, `kocor`, `semprot_daun`, `lainnya`) + multi-item produk (`fertilization_items`).
  - Penyemprotan + multi-item produk (`spraying_items`).
  - Pembungaan (`mulai`, `berbunga`, `selesai`).
  - Perkembangan buah (`pentil`, `pembesaran`, `pematangan`, `siap_panen`, `lainnya`).
- **Hierarki Panen**: `HarvestSeason` (`planned`, `active`, `completed`) -> `HarvestSession` -> `HarvestRecord` (unik per `(session_id, tree_id)` dalam kebun yang sama) -> `HarvestDetail` (per `fruit_grade`).
- **Pelaporan & Export**: Summary multi-dimensi (`tree`, `garden`, `block`, `village`, `variety`, `season`, `session`), perbandingan periode, dan export CSV anti-formula-injection (`HarvestReportController.php`).

### 2.6 QR Code Publik, Cuaca, IoT & Retensi Soft-Delete (`IMPLEMENTED`)
- **QR Code Publik**: Token acak 40 karakter alfanumerik (`TreeQrCodeService.php:19`), URL `{APP_URL}/t/{token}`, filter privasi whitelist (`PublicTreePresenter.php:16-116`) tanpa PII/koordinat/UUID internal.
- **Cuaca**: Open-Meteo API, cache TTL 30 menit, sinkronisasi terjadwal per jam (`durian:sync-weather` -> `FetchGardenWeatherJob`).
- **IoT Foundation**: Ingest telemetri via `X-IoT-Ingest-Key`, hanya menerima device berstatus `active`, otomatis memperbarui `last_seen_at`.
- **Soft-Delete & Pruning**: 23 entitas mendukung `SoftDeletes`; `durian:prune-soft-deleted` berjalan harian (retensi default 30 hari) dengan dependency guard, snapshot `audit_logs`, dan pembersihan file fisik.

---

## 3. Ringkasan Gap Bisnis Terverifikasi

- `BIZ-01` (`PARTIALLY_IMPLEMENTED`): Trait `Auditable` baru aktif pada 12 dari 37 model.
- `BIZ-02` (`PARTIALLY_IMPLEMENTED`): UI Filament `TrashBin` hanya menampilkan 11 dari 23 entitas soft-deletable.
- `BIZ-03` (`PARTIALLY_IMPLEMENTED`): Role `petani` belum memiliki permission `sync.access` untuk Sync API mobile.
- `BIZ-04` (`NOT_IMPLEMENTED`): Belum ada mekanisme notifikasi pengajuan/persetujuan blok.
