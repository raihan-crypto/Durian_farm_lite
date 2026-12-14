# API SPECIFICATION
## Sistem Informasi Manajemen Perkebunan Durian

- Versi API: `/api/v1`
- Format: JSON
- Authentication: Laravel Sanctum untuk endpoint terlindungi
- Status: kontrak awal; endpoint aktual harus diverifikasi dengan `php artisan route:list -v --path=api/v1`.

> Contoh `{uuid}` dan validasi UUID di dokumen ini mencatat kontrak/runtime yang lebih lama. Target ID hash untuk Desa/Blok/Kebun/Pohon serta kebutuhan kompatibilitas request dijelaskan di [`ID_AND_TERRITORY_CODE_SPEC.md`](../../durian-farm-specification/docs/design/ID_AND_TERRITORY_CODE_SPEC.md); endpoint dan validator belum berubah.

## 1. Standar Umum

### Base path
`/api/v1`

### Header
- `Accept: application/json`
- `Content-Type: application/json` untuk payload JSON
- `Authorization: Bearer {token}` untuk endpoint token-authenticated

### Response sukses (contoh)
```json
{
  "success": true,
  "message": "Data berhasil diambil",
  "data": {}
}
```

### Response validasi (contoh)
```json
{
  "success": false,
  "message": "Data tidak valid",
  "errors": {
    "name": ["Nama wajib diisi."]
  }
}
```

Bentuk response final harus mengikuti implementasi `ApiResponse` dan API Resource proyek. Jangan mengubah kontrak client tanpa versioning atau rencana migrasi.

## 2. Authentication

| Method | Endpoint | Tujuan | Akses |
|---|---|---|---|
| POST | `/auth/login` | Login dan memperoleh token | Publik + rate limit |
| POST | `/auth/logout` | Mencabut token aktif | Sanctum |
| GET | `/auth/me` | Profil pengguna saat ini | Sanctum |

Login harus memeriksa kredensial dan status aktif. Logout mencabut token yang sedang digunakan. Response tidak boleh mengandung password hash atau token yang tidak diperlukan.

## 3. Organisasi

| Method | Endpoint | Tujuan | Permission |
|---|---|---|---|
| GET | `/organizations` | Daftar organisasi sesuai scope | `organizations.view` |
| POST | `/organizations` | Membuat organisasi | `organizations.manage` |
| GET | `/organizations/{id}` | Detail organisasi | `organizations.view` |
| PUT/PATCH | `/organizations/{id}` | Memperbarui organisasi | `organizations.manage` |
| DELETE | `/organizations/{id}` | Menonaktifkan/menghapus sesuai kebijakan | `organizations.manage` |

Akses lintas organisasi hanya boleh untuk aktor yang secara eksplisit berwenang.

## 4. Users, Roles, Permissions

Endpoint yang telah dilaporkan tersedia:
| Method | Endpoint | Tujuan | Permission |
|---|---|---|---|
| GET | `/users` | Daftar pengguna | `users.view` |
| POST | `/users` | Membuat pengguna | `users.manage` |
| GET | `/users/{id}` | Detail pengguna | `users.view` |
| PUT/PATCH | `/users/{id}` | Memperbarui pengguna | `users.manage` |
| DELETE | `/users/{id}` | Menonaktifkan/menghapus sesuai kebijakan | `users.manage` |
| GET | `/roles` | Daftar role | `roles.view` |
| GET | `/permissions` | Daftar permission | `roles.view` |

Endpoint pengelolaan role, permission, dan assignment role belum terkonfirmasi dalam route list yang pernah dibagikan. Jika belum ada, rancang endpoint terotorisasi seperti:
- `POST /roles`
- `PUT /roles/{id}`
- `POST /roles/{id}/permissions`
- `POST /users/{id}/roles`

Endpoint usulan tersebut bukan klaim bahwa route sudah tersedia.

## 5. Endpoint Domain yang Direncanakan

Route domain berikut adalah rancangan kontrak, bukan daftar endpoint yang sudah terbukti tersedia. Sesuaikan nama controller, resource, dan permission dengan implementasi.

### Wilayah dan penugasan
- `GET|POST /villages`
- `GET|PUT|DELETE /villages/{id}`
- `GET|POST /blocks`
- `GET|PUT|DELETE /blocks/{id}`
- `GET|POST /gardens`
- `GET|PUT|DELETE /gardens/{id}`
- `POST /gardens/{id}/owners`
- `POST /gardens/{id}/farmers`
- `POST /blocks/{id}/farmers`

### Lifecycle kebun Petani (kontrak target)
- **Target yang belum diterapkan:** `POST /gardens` menerima `name` saja untuk membuat record kebun tanpa status Draft atau teks Desa sementara. Bentuk payload/respons dan penyimpanan sebelum `block_id` tersedia harus dirancang; keputusan izin operasi selama lokasi belum lengkap juga masih terbuka. Lihat [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../../durian-farm-specification/docs/design/FARMER_GARDEN_CREATION_FLOW_SPEC.md).
- `PUT /gardens/{id}` untuk **Lengkapi data** menerima `name`, `province`, `regency`, `district`, `village_id`, `block_id`, `area_m2`, serta `address`/`description` opsional.
- **Target pelengkapan:** `PUT /gardens/{id}` mengaitkan wilayah kanonik dan Blok serta menyimpan luas; respons perlu memuat indikator kelengkapan lokasi yang disepakati. Tidak ada transisi status Draft→Aktif pada rancangan terbaru.
- Kebijakan menerima/menolak endpoint operasional untuk kebun dengan lokasi belum lengkap belum diputuskan.
- Pada target, setiap Desa yang mulai digunakan menyediakan minimal 30 Blok awal secara lazy/idempoten; jangan membuat Blok untuk seluruh katalog nasional saat import. Daftar Admin hanya memuat Desa/Blok yang sudah memiliki kebun, dengan pagination dan filter server-side. Query/grouping menggunakan FK; jangan mencocokkan nama Desa. Lihat [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](../../durian-farm-specification/docs/design/NATIONAL_TERRITORY_CATALOG_SPEC.md).
- Migrasi runtime harus mempertahankan kebun existing sebagai Aktif. Perubahan lifecycle memerlukan migrasi schema yang additive/aman; kontrak ini rancangan target sampai implementasi runtime diverifikasi.

### Pohon dan pengukuran
- `GET|POST /durian-varieties`
- `GET|POST /trees`
- `GET|GET /trees/{id}`
- `PUT|PATCH /trees/{id}`
- `GET|POST /trees/{id}/measurements`
- `GET /trees/{id}/history`
- `GET /trees/{id}/qr`

### Aktivitas
- `GET|POST /fertilization-records`
- `GET|POST /care-activities` (aktivitas perawatan Web Petani: penyiraman, pemupukan, pruning)
- `GET|POST /spraying-records`
- `GET|POST /flowering-records`
- `GET|POST /fruit-development-records`
- `POST /activity-photos`

### Panen
- `GET|POST /harvest-seasons`
- `GET|POST /harvest-sessions`
- `GET|POST /harvest-records`
- `GET /harvest-reports`

### Mobile sync
- `GET /mobile/bootstrap`
- `GET /mobile/sync/pull?cursor={cursor}`
- `POST /mobile/sync/push`
- `GET /mobile/sync/status/{batch_id}`

### Dashboard dan integrasi
- `GET /dashboard/summary`

Dashboard Pohon Petani menggunakan `territory.trees_count`, `trees_by_status`, dan `territory.trees_missing_planting_data_count`. Agregat mengikuti scope akun yang sama dengan endpoint daftar pohon.
- `GET /weather`
- endpoint IoT hanya ditambahkan setelah protokol dan otorisasi perangkat ditetapkan.

## 6. Aturan API

- Semua endpoint domain terlindungi harus memeriksa autentikasi, permission, organisasi, dan penugasan yang relevan.
- Gunakan pagination untuk koleksi.
- Gunakan filter dan sort yang diizinkan secara eksplisit.
- Validasi nested resource agar relasinya berada dalam organisasi dan parent yang sama.
- Gunakan HTTP status yang konsisten: 200, 201, 204, 400, 401, 403, 404, 409, 422, 429, 500.
- Jangan mengungkap keberadaan data tenant lain melalui pesan error yang berbeda jika hal itu menimbulkan risiko enumerasi.
- Endpoint login harus memiliki rate limiting.
- Operasi yang dapat terkirim ulang perlu idempotency strategy.

## 7. Pagination dan Filter

Contoh:
`GET /trees?page=1&per_page=25&garden_id={uuid}&variety_id={uuid}&status=productive`

Filter tambahan untuk Dashboard Pohon Petani:
`GET /trees?page=1&per_page=25&missing_planting_data=1`

Filter tersebut memilih pohon yang belum memiliki `planted_at` maupun `planting_age_months`. Hasil tetap dibatasi scope user dan menggunakan pagination.

Aktivitas/Perawatan Petani:
`GET /care-activities?activity_type=watering&garden_id={uuid}&target_type=tree&from_date=2026-01-01&to_date=2026-12-31&search=kode&page=1&per_page=25`

`activity_type` menerima `watering`, `fertilization`, atau `pruning`; `target_type` menerima `tree` atau `garden`. `POST /care-activities` menerima `target_type`, `garden_id`, `tree_id` bila sasaran pohon, `activity_type`, `activity_date`, rincian jenis perawatan, dan `items` produk untuk pemupukan. Catatan per kebun hanya disimpan satu kali. Endpoint baru mensyaratkan permission aktivitas dan scope kebun yang sama dengan endpoint domain lain.

Batasi `per_page` maksimum. Validasi filter dan sort; jangan langsung memasukkan input pengguna ke nama kolom SQL.

Pembuatan Sesi Panen Otomatis:
- `POST /harvest-sessions` (`permission:harvest.manage,harvest.record`): `season_id` bersifat opsional bila `garden_id` dikirim. Jika `season_id` tidak dikirim, backend mengunci baris `gardens` dan: (a) memakai 1 musim `active` yang ada, (b) membuat atomik `Musim Panen {tahun}` berstatus `active` bila belum ada, atau (c) mengembalikan `422` bila ada >1 musim `active`.

Penjualan Hasil Panen & Revenue Bruto (Online-only):
- `GET /harvest-sales` (`permission:sales.view`): daftar transaksi penjualan terpaginasi dalam scope kebun pengguna + `summary.gross_revenue_idr` (hanya dari status `confirmed`; `null` bila belum ada transaksi terkonfirmasi).
- `POST /harvest-sales` (`permission:sales.record`): membuat transaksi `draft` atau `confirmed` beserta `items` (`harvest_record_id`, opsional `harvest_detail_id`, `unit`: `kg|buah`, `quantity_sold`, `unit_price_idr`). Backend mengunci `harvest_records` dan memvalidasi sisa kuantitas per satuan secara atomik.
- `POST /harvest-sales/{id}/confirm` (`permission:sales.record`): mengonfirmasi transaksi `draft` dengan validasi ulang sisa stok.
- `POST /harvest-sales/{id}/void` (`permission:sales.manage`): membatalkan transaksi penjualan.
- `GET /dashboard/summary` dan `GET /reports/harvest/summary` hanya menyertakan `revenue.gross_idr` / `totals.gross_revenue_idr` bila pengguna memiliki `sales.view` dan terdapat transaksi `confirmed`.

## 8. Kontrak Sinkronisasi Mobile

Push harus membawa client-generated UUID/idempotency key, tipe operasi, entitas, payload tervalidasi, dan metadata versi. Server mengembalikan hasil per item: accepted, rejected, conflict, atau retryable error.

Pull harus memakai cursor yang stabil dan mengembalikan perubahan sesuai scope pengguna. Jangan mengirim data di luar penugasan/organisasi.

## 9. OpenAPI

Buat file OpenAPI 3.x setelah route dan request/response aktual diverifikasi. Dokumentasi harus menyertakan skema request, response, status error, auth scheme, permission, pagination, dan contoh. Jangan menandai endpoint rancangan sebagai implemented.
