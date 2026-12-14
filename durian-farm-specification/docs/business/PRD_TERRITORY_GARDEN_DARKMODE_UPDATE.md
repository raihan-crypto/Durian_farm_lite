# PRD — Pembaruan Wilayah, Kebun, dan Dark Mode

- **ID**: `FEAT-TERRITORY-GARDEN-DARKMODE-02`
- **Status**: `DRAFT` — usulan produk, belum menjadi kontrak implementasi
- **Versi**: 1.2
- **Tanggal**: 2026-12-14
- **PRD terkait**: [`PRD_KEBUN_DAN_WILAYAH.md`](./PRD_KEBUN_DAN_WILAYAH.md), [`PRD_SISTEM_DURIAN_FARM.md`](./PRD_SISTEM_DURIAN_FARM.md)
- **Design Spec**: [`TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC.md`](../design/TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC.md)
- **Filter dan tampilan referensi wilayah**: [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md)
- **Aturan runtime terverifikasi**: [`BUSINESS_RULES.md`](./BUSINESS_RULES.md), [`DATA_DICTIONARY.md`](../database/DATA_DICTIONARY.md), [`RBAC_AND_SECURITY_MATRIX.md`](../security/RBAC_AND_SECURITY_MATRIX.md)
- **Target ID/kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md)
- **Repository yang mungkin terdampak saat implementasi**: specification, API, web, mobile; tinjau dampak sebelum mengubah kontrak atau skema

> Dokumen ini menambahkan kebutuhan di atas PRD Kebun dan Wilayah yang sudah ada. Jika ada perbedaan, aturan runtime terverifikasi tetap menjadi baseline sampai perubahan bisnis dan teknis disetujui. Status `DRAFT` menandakan bahwa data referensi wilayah, koordinat Desa/Blok, dan kebijakan pemulihan/purge masih perlu dipastikan.

> Revisi scope terbaru: Petani membuat kebun hanya dengan nama Kebun. Record langsung tercatat tanpa status Draft; lokasi dan Blok dilengkapi melalui fitur **Lengkapi data** yang sudah ada. Kebijakan operasi sebelum lokasi lengkap masih perlu diputuskan. Rincian target ID/kode ada pada [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md) dan alur onboarding pada [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../design/FARMER_GARDEN_CREATION_FLOW_SPEC.md). Ketentuan lama di dokumen ini tidak boleh menampilkan longitude/latitude pada form kebun Petani.

## 1. Latar Belakang

Pengguna perlu mengenali wilayah dan kebun dari daftar tanpa khawatir salah membuka form edit. Data Desa perlu mendukung cakupan nasional melalui pilihan/pencarian wilayah administrasi yang konsisten. Detail Desa, Blok, dan Kebun perlu menyatukan ringkasan lokasi serta data terkait. Aksi edit dibuat eksplisit melalui tombol **Edit**.

Pengguna juga meminta tampilan dark mode seluruh aplikasi dibuat lebih nyaman dengan mengubah palet warna saja. Struktur halaman, tata letak, fitur, dan perilaku yang telah berjalan tetap di luar perubahan visual ini.

Penghapusan data perlu dapat dipulihkan melalui soft delete dan pusat pemulihan yang hanya dapat diakses `super_admin`. Cakupan entitas, ketergantungan data, dan retensi harus diselaraskan dengan kemampuan yang telah terverifikasi sebelum implementasi.

## 2. Tujuan dan Bukan Tujuan

### Tujuan

- Menggunakan pilihan/pencarian administratif nasional Provinsi → Kabupaten/Kota → Kecamatan → Desa untuk melengkapi wilayah.
- Memisahkan katalog referensi wilayah seluruh Indonesia dari daftar operasional Admin. Dashboard Admin menampilkan Desa/Blok yang sudah digunakan kebun; katalog nasional tetap dapat dicari untuk memilih lokasi baru.
- Menjamin minimal 30 Blok awal pada Desa yang mulai digunakan secara lazy/idempoten, tanpa membuat Blok untuk seluruh Desa saat import katalog.
- Membuka halaman detail saat pengguna memilih baris Desa, Blok, atau Kebun; perubahan data hanya dimulai dari tombol **Edit**.
- Menampilkan ringkasan turunan yang relevan pada detail wilayah dan informasi lengkap kebun.
- Menampilkan peta dan penanda lokasi dari koordinat yang tersedia, dengan kejelasan apakah titiknya presisi atau perkiraan.
- Menargetkan soft delete yang dapat dipulihkan oleh `super_admin`, dengan audit dan dependency guard.
- Menggunakan ID hash internal yang stabil; kode wilayah berada pada Desa dan kode identifikasi pohon ringkas mengikuti keputusan pada [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md). Blok/Kebun tidak memerlukan kode input tersendiri.
- Menyediakan pencarian dan filter wilayah yang konsisten pada halaman Desa, Blok, dan Kebun tanpa memuat seluruh katalog nasional ke browser.
- Memperbarui warna dark mode di seluruh aplikasi tanpa mengubah susunan dan perilaku UI.

### Bukan Tujuan

- Mengganti struktur hirarki Desa → Blok → Kebun → Pohon atau aturan kepemilikan/penugasan.
- Membuat daftar administratif nasional tanpa sumber resmi, tanggal berlaku, dan proses pemeliharaan data.
- Menganggap koordinat Desa/Blok tersedia pada database/API yang ada; ketersediaannya harus diperiksa.
- Mengubah layout, navigasi, fitur, atau palet light mode sebagai bagian dari pekerjaan dark mode ini.
- Menghapus permanen data saat pengguna menekan **Hapus**.
- Memberi `super_admin` hak melewati dependency guard, audit, atau aturan keamanan.

## 3. Pengguna dan Otorisasi

Semua daftar, detail, peta, aksi tulis, restore, serta agregat mengikuti role, permission, organisasi, kepemilikan, penugasan, dan territorial scope server. UI tidak menjadi kontrol keamanan.

| Aktor | Perilaku yang diharapkan |
|---|---|
| `petani` | Melihat dan mengelola kebun dalam cakupan akun sesuai permission. |
| `super_admin` | Mengakses operasi administrasi sesuai permission, termasuk daftar data terhapus dan pemulihan yang tercatat di audit. Tetap mematuhi validasi, dependency guard, dan pencatatan audit. |

Role aplikasi pada versi ini hanya `super_admin` dan `petani`.

**Catatan:** Matriks akses dan Trash Bin saat ini belum mencakup semua entitas soft-deletable secara seragam. Persyaratan “semua data” adalah target kebijakan; cakupan per entitas harus diinventarisasi dan disetujui sebelum dianggap tersedia.

## 4. Alur Utama

### 4.1 Input Desa dan pelengkapan pilihan wilayah

`Daftarkan kebun → isi Nama Kebun → Buat kebun → dashboard menandai Lokasi belum lengkap → Lengkapi data → pilih Provinsi → Kabupaten/Kota → Kecamatan → Desa → Blok → simpan`.

- Setiap pilihan membatasi pilihan berikutnya. Kabupaten, kecamatan, dan desa bukan input bebas jika datanya tersedia di katalog referensi.
- Super Admin tetap dapat memakai form administrasi bertingkat saat katalog tersedia. Petani tidak diwajibkan mengisi seluruh tingkatan sebelum membuat Kebun.
- Pencarian pada pilihan desa panjang harus tersedia, mempertahankan pilihan sebelumnya, dan tidak menampilkan opsi anak yang tidak sesuai parent.
- Pada alur Petani, setelah parent administratif dipilih, opsi Desa menampilkan nama Desa saja dan pencarian hanya berdasarkan nama; jangan menampilkan atau mencari dengan kode Desa. Relasi tetap memakai ID referensi yang tepat sehingga nama sama pada parent berbeda tidak digabung.
- Area utama daftar hanya menampilkan pencarian nama dan satu tombol **Filter**. Panel Filter memuat wilayah bertingkat dan Status bila status domain yang relevan memang tersedia; pilihan aktif tampak sebagai chip dan tombol Filter menunjukkan jumlah filter aktif.
- Opsi wilayah filter operasional hanya memuat Provinsi/Kabupaten/Kota/Kecamatan/Desa/Blok yang mempunyai data operasional terpakai dan terlihat dalam scope Admin. Blok terpakai memiliki Kebun yang tidak dihapus; Desa terpakai memiliki Blok terpakai. Blok awal kosong tidak membuat wilayah tampil.
- Kebun tanpa relasi wilayah valid tetap dapat ditemukan melalui daftar atau pencarian nama tanpa filter wilayah, tetapi tidak menambahkan opsi wilayah. Penghapusan, pemindahan, dan pemulihan Kebun memperbarui opsi aktif/terpakai.
- Untuk tabel Katalog Referensi Admin, tampilkan **Kode Referensi** tunggal, **Nama Wilayah**, **Tingkat**, dan **Wilayah Administratif** berupa nama parent. Sembunyikan **Kode Induk** dan **Sumber / Versi** pada tabel utama tanpa menghapus metadata internal untuk relasi, audit, dan pemeliharaan dataset.
- Sumber data resmi, lisensi, versi, tanggal efektif, dan alur pembaruan katalog harus disepakati sebelum implementasi.

### 4.2 Lihat dan edit Desa

`Daftar Desa → pilih baris Desa → detail Desa`.

Detail menampilkan nama, kode Desa bila tersedia, konteks administrasi, jumlah Blok, jumlah Kebun, total Pohon, serta peta jika koordinat valid tersedia. Tombol **Edit** dan **Hapus** yang diizinkan berada di halaman detail; Hapus mengikuti konfirmasi, soft delete, dan dependency guard. Di daftar Desa hanya tampil **Lihat selengkapnya**. Memilih baris atau nama Desa tidak langsung membuka form edit. ID hash tidak ditampilkan.

### 4.3 Lihat dan edit Blok

`Daftar Blok → pilih baris Blok → detail Blok`.

Detail menampilkan nama Blok, Desa induk, jumlah Kebun di dalam Blok, total Pohon dalam kebun-kebun tersebut, status/persetujuan bila relevan, dan peta bila koordinat Blok tersedia. Kode Blok dan ID hash tidak ditampilkan. Jika koordinat Blok tidak tersedia tetapi koordinat Desa tersedia, peta boleh menunjukkan lokasi Desa dengan label **Perkiraan lokasi Desa**, bukan mengesankannya sebagai titik Blok. Tombol **Edit** adalah satu-satunya jalur untuk mengubah data Blok.

### 4.4 Tambah dan detail Kebun

`Tambah Kebun → isi nama Kebun saja → Buat kebun → Lokasi belum lengkap → Lengkapi data → pilih wilayah kanonik dan Blok, isi luas m² → simpan`.

Detail Kebun memuat:

- Nama Kebun dan status kelengkapan lokasi. Kode Kebun tidak ditampilkan.
- Desa dan Blok.
- Luas dalam meter persegi (m²), patokan/deskripsi lokasi, dan status.
- Longitude dan latitude tidak diminta atau ditampilkan pada alur Kebun Petani versi ini.
- Daftar pemilik aktif sesuai izin.
- Daftar petani yang bertugas sesuai izin.
- Daftar pohon pada kebun.
- Riwayat aktivitas kebun.
- Laporan hasil panen kebun.

Tombol **Edit** dan **Hapus** yang diizinkan berada di halaman detail. Hapus mengikuti konfirmasi, soft delete, dan dependency guard. Di daftar Kebun hanya tampil **Lihat selengkapnya**. Menu tambah/edit data terkait hanya muncul jika permission dan fungsi yang sesuai tersedia. Satu form kebun tidak mencampur form pohon, aktivitas, atau panen.

Pembuatan awal hanya meminta nama Kebun dan langsung membuat record kebun tanpa status Draft atau nama Desa sementara. Gunakan kembali alur **Lengkapi data** di dashboard untuk melengkapi hierarki wilayah kanonik, Blok, dan luas m²; patokan/deskripsi opsional. Dashboard menandai lokasi belum lengkap. Izin operasi sebelum lokasi lengkap belum diputuskan. Kebijakan Blok awal dijabarkan pada dokumen target terkait; master wilayah tetap dikelola sesuai permission.

### 4.5 Hapus dan pulihkan

- Pengguna dengan izin memilih **Hapus**; sistem menampilkan konfirmasi yang menyebut nama data dan akibatnya. Konfirmasi tidak menjanjikan hapus permanen.
- Penghapusan menandai data sebagai terhapus secara logis. Data tidak tampil di daftar aktif atau agregat normal, tetapi tetap tercatat untuk audit dan pemulihan sesuai dependency guard.
- Hanya `super_admin` dapat membuka daftar terhapus dan memilih **Pulihkan**. Pemulihan memeriksa parent, kode/nama duplikat, foreign key, konflik, dan status ketergantungan; jika gagal, UI menjelaskan penyebab serta langkah aman.
- Pemulihan tidak otomatis memulihkan parent/child terkait kecuali aturan cascade yang disetujui secara eksplisit. UI harus menunjukkan dampak pemulihan sebelum konfirmasi.
- Penghapusan permanen/retensi otomatis mengikuti kebijakan retensi yang disetujui dan dicatat; tidak menjadi kontrol untuk pengguna umum.

### 4.6 Dark mode

Pengguna dapat memakai preferensi tema aplikasi atau mengikuti preferensi perangkat sesuai perilaku yang sudah ada. Perubahan dalam scope ini hanya nilai warna semantic token untuk mode gelap. Komponen, ukuran, urutan konten, ikon, dan navigasi dipertahankan.

## 5. Kebutuhan Fungsional

| ID | Kebutuhan |
|---|---|
| `FR-TG-01` | Form Desa menyediakan pilihan administratif bertingkat Provinsi, Kabupaten/Kota, Kecamatan, dan Desa dengan validasi hubungan parent-child. |
| `FR-TG-02` | Katalog wilayah nasional berasal dari sumber resmi/versioned yang disetujui; sistem tidak mengarang atau mengubah nama/kode tanpa audit pembaruan. |
| `FR-TG-03` | Daftar Desa (`/villages`) dan Kebun (`/gardens`) menyediakan satu aksi **Lihat selengkapnya**; Edit/Hapus hanya tersedia di detail sesuai permission. Perubahan ini tidak mengubah daftar Blok atau perilaku mobile. |
| `FR-TG-04` | Detail Desa menampilkan jumlah Blok, Kebun, dan Pohon dalam scope akses, serta peta berbasis koordinat valid jika tersedia. |
| `FR-TG-05` | Detail Blok menampilkan Desa induk, jumlah Kebun dan Pohon dalam Blok, serta peta menggunakan koordinat yang diketahui dengan label ketepatan lokasi yang jujur. |
| `FR-TG-06` | Form Kebun memfilter pilihan Blok berdasarkan Desa terpilih dan mempertahankan hirarki valid saat pengguna mengubah Desa. |
| `FR-TG-07` | Detail Kebun menampilkan seluruh informasi yang tercantum pada §4.4, dengan bagian yang tidak tersedia dilabeli **Belum tersedia** atau tidak ditampilkan sesuai desain. |
| `FR-TG-08` | Ringkasan hitungan hanya menghitung record aktif yang dapat diakses pengguna dan mengikuti definisi hitungan yang sama di seluruh aplikasi. |
| `FR-TG-09` | ID Desa/Blok/Kebun/Pohon memakai ID hash internal stabil. Kode identifikasi pohon mengikuti format target pada `ID_AND_TERRITORY_CODE_SPEC.md`; kode Blok/Kebun tidak diminta sebagai input. |
| `FR-TG-10` | Aksi hapus yang diizinkan menggunakan soft delete dan tidak mengekspos operasi hapus permanen kepada pengguna umum. |
| `FR-TG-11` | Hanya `super_admin` yang dapat mengakses daftar data terhapus dan menjalankan restore; semua operasi tercatat di audit. |
| `FR-TG-12` | Restore memeriksa konflik dan dependensi. Kegagalan restore tidak mengubah status record secara parsial. |
| `FR-TG-13` | Dark mode seluruh aplikasi memakai palet baru pada Design Spec, dengan struktur visual dan perilaku tetap. |
| `FR-TG-14` | Semua status, peta, input, tabel/list, dialog, fokus, toast, chart, dan state disabled/error memiliki warna dark-mode yang konsisten dan terbaca. |
| `FR-TG-15` | Permission dan scope diperiksa pada setiap API operation; penyembunyian tombol di UI bukan pengganti otorisasi server. |
| `FR-TG-16` | Daftar operasional Desa, Blok, dan Kebun menampilkan pencarian dan satu tombol Filter; panelnya menyediakan filter wilayah bertingkat dan Status bila relevan. Opsi wilayah hanya berasal dari data operasional terpakai yang terlihat di scope Admin, dimuat server-side sesuai parent. |
| `FR-TG-17` | Pemilih Desa Petani menampilkan dan mencari nama Desa saja setelah parent dipilih; kode tidak ditampilkan/dicari. Tabel Katalog Referensi Admin menampilkan satu Kode Referensi dan Wilayah Administratif, sementara Kode Induk dan Sumber/Versi tidak tampil pada tabel utama namun tetap dipelihara sebagai metadata internal. |

## 6. Data, ID, dan Katalog Wilayah

- Runtime saat ini masih memakai UUID serta generator kode untuk Desa/Blok/Kebun/Pohon; ini catatan baseline, bukan target produk.
- Target mengubah ID empat entitas menjadi ID hash acak stabil, menghapus kode tampilan Blok/Kebun, dan membentuk kode pohon ringkas dari kode Desa, nomor kebun, nomor pohon, serta kode varietas. Sumber/format nasional kode Desa tetap mengikuti keputusan di spesifikasi kode.
- Referensi administratif harus memiliki metadata sumber, versi, waktu sinkronisasi, relasi parent, serta proses untuk menandai perubahan/pemekaran. Jangan menanam enum tak terversi yang sulit diperbarui.
- Pola filter operasional dan kolom tampilan Katalog Referensi Admin mengikuti [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md); tampilan ringkas tidak menghapus metadata provenance atau kode induk dari penyimpanan internal.
- Definisi aktif/terpakai untuk pilihan wilayah adalah relasi operasional: Blok memiliki Kebun yang tidak dihapus dan Desa memiliki Blok terpakai. Status katalog atau persetujuan bukan pengganti definisi tersebut.
- Data runtime dan dokumen berstatus `VERIFIED` hanya diperbarui setelah migrasi benar-benar diterapkan dan diverifikasi.
- Skema yang tersedia mencatat latitude/longitude pada Kebun dan Pohon. Ketersediaan koordinat pada Desa/Blok belum dikonfirmasi pada kamus data ini; peta pada detail Desa/Blok bergantung pada verifikasi model, API, dan proses input koordinat.
- Koordinat peta harus memiliki validasi rentang dan status akurasi/sumber. Peta gagal dimuat tidak boleh menggagalkan bagian informasi lain.

## 7. Penghapusan, Pemulihan, dan Audit

Baseline runtime: 23 entitas tercatat mendukung soft delete, pruning harian dengan retensi default 30 hari, dependency guard, snapshot audit, dan pembersihan file. Trash Bin UI hanya mencakup sebagian entitas. Target baru ini memperluas kebijakan, sehingga tidak boleh dideskripsikan sebagai implementasi yang sudah tersedia.

Sebelum implementasi, inventarisasi semua entitas yang dapat dihapus, relasi parent-child, aset media, histori yang wajib dipertahankan, scope restore, kebijakan uniqueness ketika record berada di Trash Bin, masa retensi, serta dampak pada sync tombstone/mobile. Restore dan purge harus idempotent, diaudit, aman terhadap retry, dan tidak mengekspos record lintas organisasi.

## 8. Persyaratan Nonfungsional dan Aksesibilitas

- Kontras teks dark mode memenuhi WCAG 2.2 AA untuk ukuran teks terkait; batas kontrol dan fokus memenuhi kontras non-teks. Status tidak dibedakan melalui warna saja.
- Dukungan ukuran teks besar, zoom, keyboard, pembaca layar, reduced motion, dan Android touch target mengikuti Design Spec dasar.
- Peta memiliki alternatif lokasi tekstual (nama administrasi dan koordinat jika diizinkan). Jangan bergantung pada warna marker saja.
- Peta/katalog eksternal tunduk pada ketersediaan jaringan, atribusi, privasi, kebijakan lisensi, dan cache sesuai vendor yang disetujui.
- Detail tetap usable saat agregat atau peta gagal dimuat; tunjukkan error lokal pada bagian terkait dan sediakan retry jika relevan.

## 9. Kriteria Penerimaan

- [ ] Pilihan wilayah tersusun Provinsi → Kabupaten/Kota → Kecamatan → Desa dan tidak memungkinkan kombinasi parent-child yang tidak valid.
- [ ] Halaman Desa, Blok, dan Kebun hanya menampilkan pencarian serta satu tombol Filter; panel filter memuat wilayah dan status yang relevan.
- [ ] Opsi wilayah hanya menampilkan tingkatan yang memiliki data terpakai dalam scope Admin; Blok kosong tidak membuat wilayah tampil.
- [ ] Kebun tanpa lokasi valid tetap dapat ditemukan melalui daftar/pencarian tanpa filter wilayah, tetapi tidak menambah pilihan wilayah.
- [ ] Menghapus, memindahkan, atau memulihkan Kebun memperbarui pilihan wilayah terpakai secara konsisten.
- [ ] Pemilih Desa Petani menampilkan nama saja dan tidak menerima pencarian kode; kode referensi tetap terlihat pada tabel katalog Admin sebagai satu kolom.
- [ ] Tabel katalog Admin mengganti Kode Induk dan Sumber/Versi dengan Wilayah Administratif; metadata internal tetap tersedia untuk relasi dan tata kelola dataset.
- [ ] Dataset nasional punya sumber, versi, dan tanggal pembaruan yang jelas sebelum digunakan.
- [ ] Dashboard Admin hanya menampilkan Desa dan Blok yang telah dipakai kebun; pemilihan Petani tetap dapat mencari semua Desa dari katalog nasional.
- [ ] Desa yang mulai digunakan memiliki minimal 30 Blok awal; import katalog tidak membuat Blok kosong nasional.
- [ ] Daftar Desa dan Kebun menampilkan **Lihat selengkapnya** tanpa tombol Edit/Hapus; halaman detail menyediakan tindakan yang diizinkan.
- [ ] Daftar Blok mempertahankan perilaku yang sudah berlaku karena tidak termasuk revisi ini.
- [ ] Detail Desa dan Blok menampilkan jumlah turunan sesuai scope dan definisi hitung yang disepakati.
- [ ] Peta hanya menyatakan lokasi yang didukung koordinat; lokasi perkiraan diberi label dan memiliki alternatif teks.
- [ ] Detail Kebun memuat data, pohon, aktivitas, dan laporan panen sesuai izin.
- [ ] Kode Desa hanya ditampilkan pada konteks administrasi yang memang membutuhkannya, termasuk satu kolom Kode Referensi di katalog Admin; kode tidak muncul/dipakai untuk mencari Desa pada alur pilih Petani. ID hash tidak tampil dan tidak berubah saat lokasi/parent berubah.
- [ ] Kebun dapat dibuat sebelum wilayah/Blok lengkap dan dilengkapi dari dashboard Petani yang sudah ada.
- [ ] Hapus oleh pengguna berizin menghasilkan soft delete; hanya `super_admin` dapat memulihkan; restore memeriksa konflik dan menulis audit.
- [ ] Perubahan dark mode hanya memengaruhi warna, tidak mengubah layout atau perilaku fitur.
- [ ] Kegagalan peta/katalog/agregat tidak menutupi data lain dan memiliki state error yang jelas.

## 10. Keputusan yang Perlu Disetujui Sebelum Implementasi

1. Sumber resmi, lisensi, dan mekanisme pemutakhiran data Provinsi/Kabupaten/Kecamatan/Desa tingkat nasional.
2. Apakah koordinat Desa dan Blok perlu ditambahkan; sumber, akurasi, izin edit, serta siapa yang boleh mengubahnya.
3. Penyedia peta, kebijakan tile/API, atribusi, cache, dan kebutuhan peta offline.
4. Definisi status yang dihitung sebagai “Pohon tertanam” pada agregat Desa/Blok.
5. Cakupan entitas “semua” untuk soft delete, entitas yang tidak boleh dihapus, durasi retensi, dan apakah purge otomatis tetap 30 hari.
6. Restore satu record atau restore dependency tree; cara menangani kode duplikat/unique setelah record baru dibuat.
7. Apakah `super_admin` juga memakai soft delete saat menghapus; dokumen ini mengusulkan semua aksi hapus sebagai soft delete, sementara restore hanya bagi `super_admin`.
8. Verifikasi palet dark mode akhir dengan contrast checker dan perangkat Android aktual sebelum penetapan sebagai token terverifikasi.
9. Algoritma ID hash, kode resmi Desa, model record kebun sebelum Blok dipilih, serta nasib kode legacy.
