# Offline-First Mobile Sync Contract (`/api/v1/sync/*`)

- **Status**: `VERIFIED` untuk API dan mapping mobile; kebijakan konflik per entitas masih `PENDING_DECISION`.
- **Tanggal audit**: 2026-11-26.
- **Sumber**: `SyncController.php`, `SyncEngineService.php`, `SyncPullRequest.php`, `SyncPushRequest.php`, `IdempotencyMiddleware.php`, `CheckPermission.php`, `RoleRedesignSeeder.php`, dan implementasi Flutter di workspace.
- **Terkait**: [`../database/MOBILE_SQLITE_SCHEMA.md`](../database/MOBILE_SQLITE_SCHEMA.md).

Dokumen ini memisahkan kontrak API yang berjalan dari keputusan produk yang belum disahkan. Perubahan perilaku sync/RBAC harus melalui persetujuan dan security review sesuai change management.

> Kontrak runtime saat ini memakai UUID pada sejumlah ID/validasi. Target migrasi ID hash untuk Desa/Blok/Kebun/Pohon dan dampaknya pada payload, antrean, tombstone, serta kompatibilitas klien dijelaskan di [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md); kontrak ini belum berubah.

## 1. Endpoint dan otorisasi

| Method | Path | Izin middleware | Fungsi |
|---|---|---|---|
| `GET` | `/api/v1/sync/bootstrap` | `auth:sanctum`, `active`, `permission:sync.access` | Snapshot awal sesuai scope wilayah pengguna. |
| `GET` | `/api/v1/sync/changes` | Sama | Delta pull dan tombstone soft delete. |
| `POST` | `/api/v1/sync/pull` | Sama | Alias delta pull. |
| `POST` | `/api/v1/sync/push` | Izin di atas, `throttle:sync-batch`, `idempotent` | Push batch transaksi offline. |
| `GET` | `/api/v1/sync/logs` | `sync.access` **atau** `audit.view` | Log sync yang diizinkan; middleware meloloskan salah satu permission. |

Middleware mengizinkan request jika pengguna memiliki **salah satu** permission yang diminta (super admin melewati pemeriksaan permission), tetapi seluruh endpoint tetap memerlukan sesi aktif. Hak akses ditentukan permission, bukan nama role pada aplikasi.

### 1.1 Role dan scope aktual

| Role saat ini | `sync.access` pada seeder | Scope bootstrap aktual |
|---|---|---|
| `super_admin` | Bypass middleware permission | Tidak dibatasi oleh `TerritoryScopeService`. |
| `admin` | Ya | Tidak dibatasi oleh `TerritoryScopeService`; tetap terikat permission endpoint dan kebijakan organisasi runtime. |
| `tenaga_kerja` | Ya | Kebun dengan penugasan kebun/blok aktif. Tanpa profil/penugasan, hasil scope kosong. |
| `petani` | Tidak pada `RoleRedesignSeeder` saat ini | Jika `sync.access` diberikan secara eksplisit, scope hanya kebun dengan relasi kepemilikan aktif. Tanpa profil owner, scope kosong. |
| `pemerintah_desa` | Tidak | Jika permission ditambahkan oleh konfigurasi lain, scope dibatasi ke desa akun dan kebun di blok desa tersebut. |
| `owner` / role legacy lain | Tidak dapat diasumsikan | Akun legacy perlu memeriksa role dan permission aktual; migrasi role lama diarahkan ke `petani`. |

**Implikasi UI:** login yang berhasil tidak berarti akun boleh sync. Pada HTTP `403`, UI menyatakan akun tidak memiliki izin sinkronisasi dan mengarahkan pengguna ke admin; jangan mengulang request terus-menerus. Respons sukses dengan array `gardens`/`trees` kosong berarti belum ada data dalam scope/penugasan, bukan kegagalan sync. UI menawarkan instruksi untuk meminta penugasan atau relasi kepemilikan diperiksa. Jangan mengungkapkan data di luar scope untuk membantu pencarian.

Nama role dalam tabel adalah konfigurasi seeder saat audit, bukan allowlist tetap. Perubahan pemberian `sync.access` adalah keputusan RBAC dan memerlukan persetujuan eksplisit sebelum implementasi.

## 2. Bootstrap (`GET /api/v1/sync/bootstrap`)

Snapshot sukses memuat `server_time`, `user` (identitas ringkas, role, profil farmer jika ada), `villages`, `blocks`, `gardens`, `durian_varieties`, `product_categories`, `agricultural_products`, `trees`, `harvest_seasons`, `harvest_sessions`, dan `reference_options`.

- Desa, blok, kebun, pohon, musim, dan sesi mengikuti `TerritoryScopeService`.
- Varietas, kategori, dan produk hanya memuat data aktif; hasil master yang di-cache (3600 detik) wajib disimpan sebagai array polos (`->toArray()`) agar selalu diserialisasi sebagai JSON Array `[]` (menghindari `__PHP_Incomplete_Class` saat `CACHE_SERIALIZABLE_CLASSES=false` di Laravel 13).
- Field desimal (`area_hectares`, `latitude`, `longitude`) dapat dikirim sebagai JSON string desimal (`"12.5000"`, `"-6.9123450"`) maupun angka (`num`) atau `null`; klien mobile wajib mem-parse aman (`num | String | null`) tanpa cast paksa `as num?`.
- Pohon memuat `id`, `garden_id`, `variety_id`, kode/nama, tanggal tanam, `planting_age_months`, koordinat, status, catatan, `qr_token`, serta waktu perubahan. `qr_token` bernilai token publik hanya jika QR aktif; selain itu `null`.
- Musim hanya berstatus `planned` atau `active`; sesi dibatasi 200 terbaru.
- Snapshot disimpan ke SQLite dalam satu transaksi; checkpoint `lastSyncAt` hanya diperbarui setelah persist berhasil.
- Bootstrap gagal pada API, parsing, membuka database, atau transaksi persist harus berstatus gagal. Jangan mengubahnya menjadi sukses atau mengosongkan tabel sebagai fallback.

## 3. Delta pull (`GET /sync/changes`, `POST /sync/pull`)

- Entitas yang dapat ditarik: `villages`, `blocks`, `gardens`, `durian_varieties`, `product_categories`, `agricultural_products`, `trees`, `harvest_seasons`, `harvest_sessions`, `tree_measurements`, `fertilization_records`, `spraying_records`, `flowering_records`, `fruit_development_records`, `harvest_records`.
- Parameter: `since` (ISO timestamp opsional), `entities` (subset opsional), `limit` (`1..500`, default `200`), dan `cursor` opsional.
- Urutan aktif deterministik `(timestamp ASC, id ASC)`; tombstone `(deleted_at ASC, id ASC)`. Cursor mengunci `snapshot_time`; format/rentang waktu tidak valid ditolak `422`.
- Respons memuat `server_time`, `snapshot_time`, `since`, `changes`, `tombstones`, `deleted_ids`, `has_more`, dan `next_cursor`.
- Mobile menerapkan setiap halaman secara atomik dan menerapkan tombstone ke tabel master. Antrean aktivitas dan foto tidak boleh disentuh oleh tombstone master.
- `lastSyncAt` baru maju setelah semua halaman berhasil dipersist. Jika satu halaman gagal, tampilkan gagal dan biarkan checkpoint lama agar retry dapat melanjutkan dengan aman.

## 4. Batch push (`POST /sync/push`)

Entitas push: `tree_measurement` (`trees.measure`), `fertilization`, `spraying`, `flowering`, `fruit_development` (`activities.record`), `harvest_session`, `harvest_record` (`harvest.record`). Server memeriksa permission entitas dan akses ke kebun.

1. `client_transaction_id` yang sebelumnya sukses menghasilkan `synced` dengan `duplicate: true` tanpa menulis ulang.
2. UUID `entity_id` yang telah digunakan dapat menghasilkan `conflict` dengan informasi server.
3. Operasi dicatat per item sebagai sukses, konflik, atau gagal; retry harus memakai identitas transaksi yang stabil.
4. Klien mengubah status antrean menjadi `synced`, `conflict`, atau `failed` hanya berdasarkan hasil item; kegagalan batch menandai item terkait gagal dan mempertahankan payload.
5. HTTP `401` mempertahankan item antrean dan meminta login ulang. `403` ditampilkan sebagai masalah izin/scope, bukan masalah jaringan.

### 4.1 Kebijakan konflik

Perilaku runtime saat ini menandai item konflik dan menyimpan pesan server, tetapi belum menyediakan kebijakan resolusi seragam atau pilihan merge untuk tiap entitas. **Keputusan per entitas masih `PENDING_DECISION`**. Sampai keputusan disahkan:

- Jangan otomatis menimpa versi server, menghapus versi lokal, atau menjanjikan last-write-wins.
- Pertahankan payload lokal beserta status konflik dan tampilkan pesan konflik secara terpisah dari gagal jaringan.
- Sediakan eskalasi/manual review; hindari tombol penyelesaian yang memberi kesan merge telah dilakukan jika belum ada implementasi.

## 5. Siklus SQLite dan status UI lintas sync

1. Inisialisasi driver dilakukan sebelum aplikasi membuat repository: Android/iOS menggunakan plugin native `sqflite`; Linux/macOS/Windows menggunakan `sqflite_common_ffi` setelah `sqfliteFfiInit()` dan `databaseFactory = databaseFactoryFfi`.
2. Buka/migrasi SQLite gagal = error lokal yang terlihat. Jangan melanjutkan seolah bootstrap sukses dan jangan mengembalikan daftar kosong sebagai pengganti error.
3. Setelah login, kegagalan bootstrap tidak membatalkan sesi valid, tetapi harus muncul sebagai status peringatan/gagal di dashboard dengan aksi **Coba lagi**. Data lokal sebelumnya tetap dapat dibaca jika database tersedia.
4. Kegagalan baca lokal menampilkan keadaan “Data lokal belum dapat dibaca”, bukan empty state “Belum ada kebun/pohon”. Empty state hanya boleh dipakai setelah query berhasil dan mengembalikan nol baris.
5. Status harus membedakan: **Belum disinkronkan**, **Menyinkronkan**, **Tersinkron**, **Gagal**, **Konflik**, **Izin ditolak**, dan **Belum ada penugasan/data dalam scope**. Warna selalu disertai label/ikon/teks.
6. Setelah persist bootstrap/delta sukses, refresh query lokal `gardens` dan `trees`, lalu perbarui angka/dashboard. Jangan menghitung angka dari respons parsial yang gagal disimpan.
7. Error teknis lengkap boleh dicatat untuk diagnosa, tetapi teks utama UI ringkas dan dapat ditindaklanjuti; jangan tampilkan stack trace/secret/token.

## 6. Relasi sync dan SQLite yang wajib dijaga

- Kunci cache data lokal mengikuti scope pengguna; jangan gabungkan scope lintas akun tanpa isolasi dan aturan pergantian akun yang eksplisit.
- `sync_queue.owner_user_id` mengikat antrean ke pengguna. Record legacy dengan owner `NULL` dikarantina dan tidak diatribusikan otomatis.
- Kegagalan DB, API, upload, atau pembacaan tidak boleh menghapus antrean, draft, foto, maupun checkpoint yang masih valid.
- Tabel, versi, dan migrasi lokal dijabarkan pada [`MOBILE_SQLITE_SCHEMA.md`](../database/MOBILE_SQLITE_SCHEMA.md). Kebijakan merge tetap menunggu keputusan produk.
