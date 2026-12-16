# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## Sistem Informasi Manajemen Perkebunan Durian

- Versi dokumen: 1.1 (draft kerja)
- Tanggal: 5 Desember 2026
- Status: Draft berdasarkan kebutuhan proyek yang telah dibahas
- Pemilik produk: Perlu ditetapkan
- Platform: Web application, REST API, Flutter mobile application

## 1. Ringkasan Produk

Sistem Informasi Manajemen Perkebunan Durian adalah aplikasi terintegrasi untuk mengelola data organisasi perkebunan, wilayah, kebun, blok, pohon durian, petani, pemilik kebun, aktivitas pemeliharaan, perkembangan tanaman, dan hasil panen. Sistem menyediakan dashboard web bagi Super Admin dan aplikasi mobile bagi Petani. Aplikasi mobile dirancang dengan pendekatan offline-first agar pencatatan lapangan tetap dapat dilakukan ketika koneksi internet terbatas.

## 2. Masalah yang Ingin Diselesaikan

1. Data kebun, blok, pohon, pemilik, dan petani perlu dikelola secara terpusat.
2. Riwayat pengukuran dan aktivitas setiap pohon perlu terdokumentasi.
3. Pencatatan pemupukan, penyemprotan, pembungaan, perkembangan buah, dan panen perlu konsisten.
4. Data lapangan perlu dapat dikumpulkan melalui perangkat mobile.
5. Pengelola membutuhkan ringkasan dan laporan untuk memantau kondisi perkebunan.
6. Data antarorganisasi harus terisolasi.
7. Foto dokumentasi dan proses sinkronisasi perlu dikelola dengan aman.

## 3. Tujuan Produk

- Menyediakan sumber data perkebunan yang terpusat dan konsisten.
- Memudahkan pengelolaan struktur wilayah: desa, blok, kebun, dan pohon.
- Menyediakan riwayat lengkap perkembangan dan aktivitas pohon.
- Memudahkan petani mencatat kegiatan melalui aplikasi mobile.
- Menyediakan laporan aktivitas dan hasil panen.
- Mendukung pencatatan offline dan sinkronisasi saat jaringan tersedia.
- Menjaga keamanan, auditabilitas, dan isolasi data organisasi.

## 4. Bukan Tujuan / Di Luar Cakupan Awal

Fitur berikut tidak termasuk rilis awal kecuali disetujui sebagai perubahan ruang lingkup:
- Akuntansi dan pembukuan keuangan lengkap.
- Penggajian dan payroll.
- Marketplace dan penjualan online.
- Manajemen biaya operasional secara menyeluruh.
- Sistem inventori komersial lengkap.
- Prediksi hasil panen berbasis AI.
- Pengendalian perangkat IoT secara operasional.
- Otomasi penyiraman atau perangkat fisik.

Fondasi tabel monitoring area, perangkat IoT, dan telemetry telah direncanakan/disiapkan untuk pengembangan lanjutan, bukan berarti integrasi IoT sudah aktif.

## 5. Pengguna dan Peran

| Peran | Tanggung jawab utama |
|---|---|
| Super Admin | Mengelola konfigurasi, pengguna, data, dan pengawasan sistem lintas organisasi sesuai kebijakan |
| Petani | Mengelola kebun yang menjadi cakupan akun dan mencatat kegiatan perkebunan sesuai izin |

Pada versi ini hanya ada dua role aplikasi: **Super Admin** dan **Petani**. Pemilik kebun adalah hubungan/kategori bisnis yang melekat pada profil atau relasi kepemilikan, bukan role aplikasi tersendiri. Pengunjung QR hanya dapat melihat whitelist informasi publik tanpa akun atau role aplikasi. Petugas lapangan, admin organisasi, pengelola/manajer, dan pemerintah desa tidak termasuk pengguna/role pada versi ini.

## 6. Ruang Lingkup Fitur

> Target produk ID hash dan kode tampilan Desa saja dirinci di [`durian-farm-specification/docs/design/ID_AND_TERRITORY_CODE_SPEC.md`](../../durian-farm-specification/docs/design/ID_AND_TERRITORY_CODE_SPEC.md). PRD ini tidak menyatakan bahwa perubahan tersebut telah diterapkan pada runtime.

### 6.1 Organisasi dan pengguna
- Mendukung lebih dari satu organisasi.
- Super Admin mengelola akun pengguna, status aktif, role, dan permission; role yang tersedia hanya Super Admin dan Petani.
- Petani mengakses fungsi operasional sesuai izin serta hubungan kepemilikan/penugasan yang berlaku.
- Memastikan pengguna hanya dapat mengakses data organisasi yang berhak diakses.
- Menyediakan audit untuk perubahan data penting.

### 6.2 Wilayah dan kebun
- Mengelola desa.
- Desa, Blok, Kebun, dan Pohon memiliki ID internal acak berbentuk hash yang stabil; algoritma dan bentuk teknisnya mengikuti keputusan spesifikasi target sebelum migrasi.
- Hanya Desa memiliki kode tampilan khusus. Blok, Kebun, dan Pohon adalah pengelompokan/entitas relasional tanpa kode tampilan; kode Desa tidak digabung ke identitas anak.
- Master Desa menyimpan nama serta konteks administratif nasional setelah dilengkapi. Record Desa dapat dimulai dengan nama saja dan dilengkapi dari dashboard Petani melalui alur **Lengkapi data** yang sudah ada.
- Katalog wilayah mencakup Indonesia dan dipilih secara bertingkat. Setiap Desa yang mulai digunakan menyediakan minimal 30 Blok awal (`Blok 01`–`Blok 30`) secara lazy/idempoten; import katalog tidak membuat Blok untuk semua Desa. Dashboard Admin menampilkan Desa/Blok yang sudah dipakai kebun saja. Detail: [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](../../durian-farm-specification/docs/design/NATIONAL_TERRITORY_CATALOG_SPEC.md).
- Mengelola kebun dalam blok.
- Mengelola pemilik kebun dengan relasi banyak-ke-banyak.
- Mengelola profil petani dan cakupan kebun/blok yang relevan; penugasan adalah hubungan bisnis, bukan role tambahan.
- Memastikan satu kebun dapat memiliki lebih dari satu pemilik dan satu pemilik dapat memiliki lebih dari satu kebun.
- Target alur Petani: tahap awal hanya meminta nama Kebun dan langsung mencatat kebun tanpa status Draft atau nama Desa sementara. **Lengkapi data** yang sudah tersedia meminta Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok, dan luas m² (patokan/deskripsi opsional). Dashboard menandai lokasi belum lengkap. Izin operasi selama lokasi belum lengkap dan model penyimpanan sebelum `block_id` tersedia perlu diputuskan sebelum implementasi. Nomor/kode kebun tidak dibuat atau ditampilkan. Detail rancangan: [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../../durian-farm-specification/docs/design/FARMER_GARDEN_CREATION_FLOW_SPEC.md).
- Luas kebun diisi pada langkah pelengkapan setelah kebun dibuat dan menggunakan m² untuk penyimpanan, API, serta tampilan. Migrasi nilai lama hektare mengalikan nilainya dengan 10.000. Patokan/deskripsi lokasi juga dilengkapi setelah pembuatan. Form Petani tidak meminta longitude/latitude.

### 6.3 Pohon durian
- Setiap pohon memiliki ID hash internal yang stabil. ID internal tidak ditampilkan sebagai kode pohon.
- Pohon terhubung langsung ke satu kebun.
- Data pohon meliputi varietas, tanggal tanam, koordinat, status, dan foto.
- Pohon tidak dihubungkan langsung ke blok; hubungan blok diperoleh melalui kebun.
- Menyediakan QR Code untuk membuka halaman publik dengan informasi yang dibatasi.

### 6.4 Pengukuran pohon
- Menyimpan riwayat pengukuran, bukan hanya nilai terbaru.
- Data dapat mencakup diameter batang, tinggi pohon, lebar tajuk, tanggal pengukuran, petugas, catatan, dan foto.
- Pengukuran baru tidak boleh menghapus riwayat sebelumnya.

### 6.5 Aktivitas perkebunan
- Pencatatan pemupukan dengan satu atau lebih produk.
- Pencatatan penyemprotan dengan satu atau lebih produk.
- Pencatatan pembungaan.
- Pencatatan perkembangan buah.
- Dokumentasi foto aktivitas.
- Aktivitas dapat dikaitkan dengan pohon atau cakupan area sesuai rancangan data dan aturan bisnis.

### 6.6 Panen
- Pengelolaan musim panen.
- Pengelolaan sesi panen pada kebun.
- Pencatatan hasil panen per pohon.
- Data minimal meliputi jumlah buah dan berat total.
- Detail mutu/grade bersifat opsional jika diaktifkan.
- Data panen harus konsisten dengan kebun dan sesi panen terkait.

### 6.7 Cuaca dan IoT
- Provider cuaca aktif adalah Data Prakiraan Cuaca Terbuka BMKG berdasarkan kode wilayah Desa tingkat IV (`villages.reference_code` format Kepmendagri `XX.XX.XX.XXXX`); detail integrasi ada di [`BMKG_WEATHER_API_SPEC.md`](../../durian-farm-specification/docs/design/BMKG_WEATHER_API_SPEC.md).
- Cuaca ditampilkan sebagai prakiraan tingkat Desa selama 3 hari, dengan atribusi **Sumber: BMKG** serta cache berbagi per Desa dan pembatasan request di bawah batas 60 req/menit/IP. Koordinat Desa dipertahankan untuk peta/lokasi lain, bukan sebagai sumber cuaca.
- Menyimpan data pemantauan area dan telemetry perangkat sebagai fondasi.
- Integrasi IoT operasional ditunda sampai perangkat, protokol, dan kebutuhan ditetapkan.

### 6.8 Aplikasi mobile
- Flutter/Dart.
- SQLite lokal untuk penyimpanan offline.
- Login dan pengambilan data sesuai penugasan.
- Form aktivitas lapangan.
- Foto dan QR scanner.
- Antrean sinkronisasi push/pull.
- Status data lokal: menunggu, tersinkron, gagal, atau konflik.

## 7. Kebutuhan Dashboard dan Laporan

Dashboard Super Admin dan Petani memiliki susunan sesuai tugas masing-masing; perubahan UI pada revisi ini hanya untuk Petani dan tidak mengubah UI Super Admin. Dashboard Petani memuat jumlah kebun, luas total, jumlah pohon, panen, revenue, dan kartu kebun. Panen dapat ditampilkan dalam kg atau butir sebagai unit terpisah. Revenue berformat Rupiah; bila belum tersedia dari sumber data, UI menyatakan **Belum tersedia**, bukan Rp0. Kartu kebun pada Dashboard dan menu Kebun menampilkan nama serta konteks Desa/Blok bila tersedia, tanpa nomor/kode kebun, luas, atau populasi pohon; seluruh kartu membuka kebun tanpa tombol terpisah.

Setelah kebun dipilih, Dashboard Kebun menampilkan ringkasan berformat kartu dengan nilai khusus kebun aktif, **Ringkasan & Cuaca**, **Info Kebun**, **Pohon**, **Aktivitas/Perawatan**, dan **Panen**. Dashboard Pohon mencakup semua pohon dalam scope Petani; kartu tiap pohon menampilkan nama bila tersedia, kebun asal, varietas, status, dan umur/tanggal tanam bila tersedia; kode/ID pohon tidak ditampilkan. Detail Pohon memuat **Pengukuran & riwayat** dan QR. Aktivitas/Perawatan mencakup **Penyiraman**, **Pemupukan**, dan **Pruning**, dengan sasaran per pohon atau per kebun. Jenis **Penyemprotan**, **Pembungaan**, dan **Perkembangan buah** yang sudah ada tetap didukung. Panen memuat **Sesi & catatan panen** serta **Laporan**. Cuaca mengikuti kebun aktif dan tidak ditampilkan global. Data harus difilter berdasarkan izin dan scope akun.

## 7.1 Aktivitas/Perawatan Petani

Web Petani menyediakan ruang kerja aktivitas dengan tab jenis Penyiraman, Pemupukan, dan Pruning. Setiap catatan menyimpan tepat satu sasaran: satu pohon dalam kebun yang sama atau satu kebun. Pemupukan memiliki item produk/dosis; penyiraman mendukung metode dan volume air opsional; pruning mencatat jenis pruning. Riwayat dapat difilter berdasarkan kebun, sasaran, tanggal, serta pencarian pohon/kebun, dan dipaginasi. Endpoint lama per pohon tetap tersedia agar klien terdahulu tetap kompatibel. Aktivitas perawatan web yang baru belum dimasukkan ke API sinkronisasi offline Mobile.

### Dampak perubahan

- **Database:** migration aditif menambahkan `care_activities` dan `care_activity_items`; data lama tidak diubah atau dipindahkan.
- **API:** endpoint baru `GET|POST /care-activities`; endpoint lama tidak dihapus atau diubah kontrak request-nya.
- **Keamanan:** daftar dan simpan selalu memeriksa `activities.view`/`activities.record`, akses scope kebun, dan kecocokan pohon dengan kebun.
- **Web:** hanya ruang kerja Aktivitas/Perawatan Petani pada `/activities` yang memakai jenis dan form baru; modul Super Admin tetap berjalan seperti sebelumnya.
- **Mobile sync:** tidak ada perubahan SQLite, bootstrap, pull, push, atau idempotency pada implementasi ini.
- **Rollback:** hentikan penggunaan endpoint baru sebelum rollback migration; karena tabel baru tidak mengganti data lama, tabel baru dapat dihapus setelah memastikan tidak ada aktivitas Web yang perlu dipertahankan.

Dashboard Pohon menggunakan agregat jumlah pohon, status Aktif, status Sakit/Dipantau, dan jumlah pohon tanpa tanggal maupun umur tanam untuk seluruh scope Petani. Filter daftar **Data tanam belum lengkap** mengembalikan pohon dengan kedua field tanam kosong dan tetap mengikuti scope. API menambahkan field agregat `trees_missing_planting_data_count` dan filter `missing_planting_data=1`.

Dashboard Petani dapat menampilkan maksimal satu kebun terakhir yang dibuka, beberapa aktivitas terbaru lintas kebun dengan identitas kebun asal, serta pengingat untuk data yang diketahui belum lengkap dan dapat langsung dilengkapi. Tandai bagian Perlu dilengkapi dengan ikon peringatan, label **Perlu tindakan**, dan jumlah item bila tersedia; status harus jelas tanpa mengandalkan warna. Sembunyikan bagian yang tidak memiliki item, bedakan empty state dari error, dan jangan menyimpulkan kekurangan data dari kegagalan API.

Form awal tambah pohon Petani hanya meminta kebun dan varietas; ID hash dibuat secara internal dan data penanaman dilengkapi kemudian dari detail pohon. Kartu kebun tidak menampilkan kode/nomor, luas, atau populasi pohon. Aksi Edit/Hapus kebun berada di detail kebun.

Target permission untuk sinkronisasi Petani adalah `sync.access` untuk bootstrap, push, dan pull hanya pada scope akun/kebunnya. Ini tidak memberi akses ke log sync global atau data Petani lain. Permission dan kontrak runtime harus tersedia sebelum UI menyatakan sinkronisasi aktif; dokumentasi kontrak runtime tetap menjadi sumber fakta implementasi.

Laporan awal:
- Data kebun dan pohon.
- Riwayat pengukuran pohon.
- Aktivitas pemeliharaan.
- Perkembangan tanaman.
- Hasil panen per musim, sesi, kebun, dan pohon.
- Aktivitas per petani jika data penugasan tersedia.

## 8. Prinsip Produk

- Mobile-first untuk kegiatan lapangan.
- Web-first untuk administrasi dan pengawasan.
- API sebagai lapisan layanan bersama.
- Offline-first pada mobile.
- Data historis tidak ditimpa tanpa jejak.
- Multi-tenant dengan isolasi organisasi.
- Keamanan ditegakkan di backend, bukan hanya UI.
- UX sederhana dan menghindari information overload.

## 9. Indikator Keberhasilan

- Pengguna dapat menyelesaikan alur utama tanpa bantuan teknis berulang.
- Data pohon dan aktivitas dapat ditelusuri berdasarkan kebun dan pohon.
- Tidak terjadi akses lintas organisasi yang tidak sah.
- Pencatatan mobile dapat dilakukan offline dan disinkronkan dengan benar.
- Laporan menghasilkan angka yang konsisten dengan data sumber.
- Target performa API P95 ≤ 800 ms dapat dicapai pada endpoint dan beban uji yang telah disepakati. Target ini harus dibuktikan melalui pengujian, bukan diasumsikan.
- Tidak ada regresi kritis setelah rilis.

## 10. Teknologi yang Ditetapkan

| Lapisan | Teknologi |
|---|---|
| Backend | Laravel 13.43.0 |
| Bahasa backend | PHP 8.3.14 |
| Database | MariaDB 10.4.28, InnoDB, utf8mb4 |
| Admin dashboard | Laravel Filament |
| Website publik | Laravel Blade |
| REST API | Laravel, prefix `/api/v1` |
| API authentication | Laravel Sanctum |
| Mobile | Flutter / Dart |
| Offline database | SQLite |
| Cache | Laravel Cache; Redis dapat dievaluasi |
| File storage | Laravel filesystem; object storage dapat dievaluasi |
| Version control | Git |

Versi aktual pada repository harus diverifikasi sebelum perubahan dependency.

## 11. Asumsi dan Hal yang Perlu Dikonfirmasi

1. Provider cuaca target adalah Data Prakiraan Cuaca Terbuka BMKG sesuai [`BMKG_WEATHER_API_SPEC.md`](../../durian-farm-specification/docs/design/BMKG_WEATHER_API_SPEC.md). Runtime menurut laporan terakhir telah dimigrasikan ke Google Weather API; migrasi ke BMKG belum diterapkan. Backend harus memakai kode Desa tingkat IV dan menampilkan atribusi BMKG. Koordinat Desa tetap dipertahankan untuk peta, bukan sebagai sumber cuaca.
2. Domain dan topologi deployment final belum ditetapkan.
3. Batas ukuran dan retensi foto perlu ditentukan.
4. Kebijakan konflik sinkronisasi perlu disepakati berdasarkan jenis data.
5. Definisi SLA perlu menetapkan endpoint, beban, lingkungan, dan periode pengukuran.
6. Detail kolom database harus disalin dari skema aktual, bukan dibuat berdasarkan perkiraan.
7. Hak akses pemilik kebun pada aplikasi perlu dipastikan: apakah hanya data publik/laporan atau juga login khusus.

## 12. Kriteria Penerimaan Produk

Produk dapat diterima jika:
- Seluruh alur utama yang disepakati berfungsi.
- Hak akses dan isolasi organisasi lolos pengujian.
- Riwayat pengukuran dan aktivitas tersimpan dengan benar.
- Hasil panen terhubung ke sesi, kebun, dan pohon yang tepat.
- Upload foto aman dan dapat ditampilkan kembali.
- Aplikasi mobile dapat menyimpan data offline dan menyinkronkan data.
- Dokumentasi API, database, arsitektur, dan pengujian tersedia.
