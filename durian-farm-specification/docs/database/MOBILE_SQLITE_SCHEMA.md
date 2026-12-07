# Skema dan Siklus Hidup SQLite Mobile

- **Status**: `VERIFIED` terhadap `durian-farm-mobile/lib/data/local/local_database.dart` dan repository sync pada workspace revision 2026-11-26.
- **Versi database**: `2` (`currentVersion`).
- **Cakupan**: cache lokal serta antrean aktivitas/foto offline Flutter; database live dan data produksi tidak diakses.
- **Kontrak terkait**: [`../api/OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md).

> Skema ini merekam cache/antrean runtime saat ini. Migrasi ID hash target untuk Desa/Blok/Kebun/Pohon harus menyelaraskan cache dan foreign key lokal; lihat [`../design/ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md). Perubahan belum diterapkan pada SQLite.

Dokumen ini mencatat skema lokal yang ada dan perilaku yang wajib dijaga. Otorisasi server tetap menjadi sumber kebenaran; cache SQLite bukan batas otorisasi.

## 1. Inisialisasi driver per platform

Inisialisasi driver setelah `WidgetsFlutterBinding.ensureInitialized()` dan sebelum repository dibuat atau database dibuka:

| Platform | Driver | Aturan inisialisasi |
|---|---|---|
| Android | Plugin native `sqflite` | Pastikan `databaseFactoryOrNull ??= databaseFactorySqflitePlugin` (MethodChannel native `com.tekartik.sqflite`) agar aman bila incremental build melewatkan `dart_plugin_registrant.dart`; jangan pernah tetapkan factory FFI. |
| iOS | Plugin native `sqflite` | Pastikan `databaseFactoryOrNull ??= databaseFactorySqflitePlugin` (MethodChannel native `com.tekartik.sqflite`); jangan pernah tetapkan factory FFI. |
| Linux, macOS, Windows | `sqflite_common_ffi` | Panggil `sqfliteFfiInit()` dan tetapkan `databaseFactory = databaseFactoryFfi` sebelum global `openDatabase()` dipakai. |
| Web/platform lain | Tidak didukung | Gagal secara eksplisit; jangan diam-diam memakai database in-memory atau kosong. |

Entry point aplikasi memanggil `initializeDatabaseFactory()` sebelum `runApp()`. FFI menjadi dependency runtime untuk build desktop; initializer per platform mencegah FFI menggantikan driver native Android/iOS. Jika registrasi plugin Android/iOS tidak tersedia, perlakukan sebagai error inisialisasi database yang perlu ditampilkan dan didiagnosis, bukan sebagai sinkronisasi sukses.

Lokasi database: `getDatabasesPath()/durian_farm_offline.db`, kecuali ada path override untuk pengujian terisolasi.

## 2. Skema versi 2

| Tabel | Tujuan | Kolom/index penting |
|---|---|---|
| `villages` | Cache desa | `id`, `name`, wilayah administrasi, `updated_at`. |
| `blocks` | Cache blok | `id`, `village_id`, `name`, `area_hectares`, keterangan, `updated_at`. |
| `gardens` | Cache kebun | `id`, `block_id`, `name`, `area_hectares`, alamat/koordinat/keterangan, `updated_at`. |
| `durian_varieties` | Cache varietas | `id`, kode, nama, asal, keterangan, `updated_at`. |
| `product_categories` | Cache kategori | `id`, nama, keterangan, `updated_at`. |
| `agricultural_products` | Cache produk | `id`, `category_id`, nama, merek, satuan, `updated_at`. |
| `trees` | Cache pohon | `id`, `garden_id`, `variety_id`, `tree_code`, `tree_name`, `planted_at`, status, `qr_token`, catatan, `updated_at`; index pada `qr_token` dan `garden_id`. |
| `harvest_seasons` | Cache musim panen | `id`, `garden_id`, nama, tanggal mulai/akhir, status, `updated_at`. |
| `harvest_sessions` | Cache sesi panen | `id`, `season_id`, `garden_id`, tanggal panen, nama sesi, `updated_at`. |
| `sync_queue` | Antrean aktivitas offline | Primary key UUID transaksi, `owner_user_id` tetap, jenis/ID entitas, payload JSON, status, field lease, error, waktu dibuat/dikirim; index status dan `(owner_user_id, sync_status)`. |
| `photo_queue` | Antrean foto offline | Primary key UUID, owner, jenis/ID aktivitas, path lokal, caption, status, field lease, error dan waktu dibuat; index `(owner_user_id, sync_status)`. |

Tabel dibuat melalui `onCreate`; migrasi versi harus aditif dan menjaga data. DDL SQLite saat ini tidak membuat foreign key, sehingga join menggunakan identifier yang disediakan server. Baris hierarki yang terkait harus diterapkan dalam satu transaksi agar data parsial tidak ditampilkan.

## 3. Kebijakan migrasi

- `currentVersion = 2`.
- Upgrade versi 1 ke 2 menambahkan kolom `owner_user_id`, `syncing_started_at`, dan `sync_lease_id` pada kedua tabel antrean jika belum tersedia, lalu menambahkan index owner/status.
- Baris antrean lama dan path foto lokal dipertahankan. Antrean tanpa owner tetap bernilai `NULL` dan dikarantina; jangan otomatis mengaitkannya dengan akun yang baru login.
- Migrasi berikutnya menaikkan `currentVersion`, memakai pemeriksaan `oldVersion` berurutan, memeriksa kolom/index yang sudah ada, dan dijalankan dalam transaksi migrasi SQLite. Jangan menghapus lalu membuat ulang database sebagai jalan pintas.
- Kegagalan migrasi harus tetap terlihat dan tidak mengubah status migrasi menjadi sukses. Jangan memperbarui checkpoint sync ketika migrasi gagal.

## 4. Bootstrap dan pemetaan data dashboard

Bootstrap server mengirim `gardens` dan `trees` yang sudah mengikuti scope. Repository Flutter menyimpan keduanya bersama data wilayah dan varietas dalam satu transaksi. Parser mobile wajib menoleransi tipe JSON `num`, `String` desimal (mis. `"12.5000"`, `"-6.9123450"` dari cast `decimal` Laravel), atau `null` pada field `area_hectares`, `latitude`, dan `longitude` agar transaksi SQLite tidak rollback karena `TypeError`. Mapping `trees` menormalkan token QR opsional; status pohon hanya diberi default `active` jika API tidak mengirim status. Pengujian persist bootstrap/delta wajib mencakup fixture JSON riil dengan nilai desimal bertipe string. Delta pull melakukan upsert dan menerapkan tombstone server ke tabel master tanpa menghapus `sync_queue` atau `photo_queue`.

Jumlah dan daftar dashboard dibaca dari SQLite setelah transaksi bootstrap/delta berhasil:

- Daftar kebun menggabungkan `gardens` → `blocks` → `villages`.
- Daftar pohon menggabungkan `trees` → `durian_varieties` dan `gardens`.
- Query sukses dengan nol baris adalah keadaan kosong yang valid. Error membuka/membaca database adalah keadaan gagal dan tidak boleh ditampilkan sebagai nol kebun atau pohon.
- Muat ulang model lokal setelah persist selesai; jangan menghitung respons yang gagal disimpan.

## 5. Kegagalan, retensi, dan pemulihan

| Titik gagal | Perilaku wajib |
|---|---|
| Inisialisasi driver/factory | Hentikan operasi yang membutuhkan DB; tampilkan “Penyimpanan lokal belum tersedia” dan bantuan/retry yang sesuai. Jangan klaim sync sukses. |
| Membuka database atau migrasi | Laporkan error; jaga file yang ada; jangan otomatis menggantinya dengan DB kosong. |
| Query/baca lokal | Pertahankan data terakhir yang berhasil dibaca hanya bila tersedia dan beri label sudah lama; jika tidak, tampilkan error, bukan “Belum ada data”. |
| API bootstrap/parsing/transaksi SQLite | Pertahankan master lokal dan checkpoint sebelumnya; tampilkan bootstrap gagal dan sediakan retry. |
| Halaman delta atau persist | Jangan memajukan `lastSyncAt` sampai semua halaman tersimpan; retry dari checkpoint terakhir yang sukses. |
| Push, upload, konflik | Pertahankan payload antrean dan file lokal; ubah status hanya setelah ada hasil eksplisit. |
| Aplikasi dimulai ulang saat ada lease | Pulihkan lease `syncing` yang kedaluwarsa sebelum batch berikutnya; jangan reset lease yang masih aktif di proses berjalan. |

Hindari `catch (_) {}` luas di bootstrap, pembukaan database, pembacaan, atau migrasi. Exception yang memang dapat dipulihkan boleh ditangkap hanya jika error state ditampilkan, data dipertahankan, dan tersedia langkah ulang; simpan detail diagnosis tanpa kredensial/token. Error jaringan/API, penolakan izin, scope kosong, error database, dan konflik adalah keadaan UI yang berbeda.

## 6. Akses data dan isolasi akun

- Scope respons ditentukan permission dan relasi wilayah pengguna terautentikasi. Data lokal bukan bukti bahwa pengguna saat ini berhak melihatnya di server.
- Baris antrean terikat pada `owner_user_id`; `getSyncQueue` dan operasi sync dibatasi ke akun aktif. Jangan gabungkan antrean tertunda antar akun.
- Pergantian akun tidak boleh mengubah owner antrean atau memperluas akses cache. Kebijakan partisi/pembersihan cache akun yang belum diterapkan memerlukan keputusan keamanan terpisah.
- Status **Tersinkron** hanya untuk data yang dikonfirmasi server; persist lokal saja bukan bukti server menerima perubahan.

## 7. Keputusan produk yang masih terbuka

1. Pemberian `sync.access` kepada `petani`/owner dan `pemerintah_desa` adalah keputusan RBAC. Permission seeder yang berjalan dicatat pada [`../api/OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md); dokumen skema ini tidak memberikan izin.
2. Resolusi konflik per entitas (memilih versi server/lokal, merge field, atau review manual) berstatus `PENDING_DECISION`; tidak ada penimpaan otomatis yang ditetapkan.
3. Dukungan desktop memakai FFI; target distribusi produksi dan packaging perlu diverifikasi pada tiap platform.
