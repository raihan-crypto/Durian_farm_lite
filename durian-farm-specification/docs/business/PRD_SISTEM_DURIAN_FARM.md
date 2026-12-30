# Product Requirements Document — Durian Farm

- **Status**: `DRAFT` (blueprint produk; belum diaudit penuh terhadap seluruh runtime)
- **Versi**: 1.2
- **Tanggal**: 2026-12-05
- **Produk**: Durian Farm — Sistem Informasi Manajemen Perkebunan Durian
- **Platform**: Web untuk administrasi/pemantauan; mobile untuk pencatatan lapangan; API sebagai layanan lintas klien
- **Dasar penyusunan**: inventaris fungsi proyek yang disediakan pemilik produk, PRD dasar, kontrak API, aturan bisnis, keamanan/RBAC, dan kontrak sinkronisasi yang tersedia di repositori
- **Design spec**: [`PRODUCT_DESIGN_SPEC.md`](../design/PRODUCT_DESIGN_SPEC.md)
- **SQLite mobile**: [`MOBILE_SQLITE_SCHEMA.md`](../database/MOBILE_SQLITE_SCHEMA.md)
- **Kontrak offline sync**: [`OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md)
- **Business rules usulan**: [`BUSINESS_RULES_PRODUCT_DRAFT.md`](./BUSINESS_RULES_PRODUCT_DRAFT.md)
- **Target ID dan kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md)
- **Alur sesi panen, penjualan, Revenue bruto, dan UX ruang kerja Panen**: [`HARVEST_SESSION_AND_REVENUE_SPEC.md`](../design/HARVEST_SESSION_AND_REVENUE_SPEC.md)
- **Provider cuaca target BMKG**: [`BMKG_WEATHER_API_SPEC.md`](../design/BMKG_WEATHER_API_SPEC.md)

> Dokumen ini mengubah inventaris fungsi menjadi kebutuhan produk yang tidak bergantung pada Laravel, Filament, Flutter, atau vendor tertentu. Inventaris tersebut menjadi input kebutuhan, bukan bukti audit bahwa setiap butir identik dengan perilaku kode saat ini. Perilaku yang belum ditetapkan ditandai sebagai hal yang perlu dikonfirmasi.

## 1. Ringkasan Produk

Durian Farm mengelola data organisasi, wilayah, kebun, pemilik, petani, pohon, aktivitas perawatan, perkembangan tanaman, panen, cuaca, serta informasi pohon yang diakses publik melalui QR. Pada versi ini hanya ada dua role aplikasi: `super_admin` dan `petani`. Super Admin bekerja melalui web untuk administrasi dan pengawasan; Petani mengelola kebun dalam cakupan akun serta mencatat pekerjaan melalui mobile yang dapat bekerja offline dan menyinkronkan perubahan ketika jaringan tersedia.

Produk harus menjaga isolasi organisasi dan cakupan wilayah, mempertahankan histori operasional, serta menampilkan status simpan dan sinkronisasi dengan jujur. Sistem menyediakan audit perubahan dan pengelolaan siklus data sesuai kebijakan retensi.

## 2. Masalah dan Tujuan

### Masalah

- Data kebun, wilayah, pohon, pemilik, dan petugas tersebar atau tidak konsisten.
- Riwayat kondisi pohon, aktivitas, dan panen sulit ditelusuri.
- Kegiatan lapangan perlu tetap dicatat saat koneksi lemah.
- Manajer memerlukan ringkasan dan laporan yang mengikuti cakupan izin.
- Kesalahan akses lintas organisasi/wilayah dan pengungkapan data pribadi harus dicegah.

### Tujuan

1. Menjadi sumber data yang konsisten untuk wilayah, kebun, pohon, aktivitas, dan panen.
2. Memudahkan petugas menyimpan catatan lapangan secara online maupun offline.
3. Menampilkan histori dan ringkasan yang dapat ditelusuri ke sumber datanya.
4. Menyediakan pengelolaan pengguna berbasis peran, izin, organisasi, dan penugasan.
5. Menyediakan halaman informasi pohon publik yang menjaga privasi.
6. Memberikan operasi yang dapat dipulihkan ketika validasi, jaringan, upload, atau sinkronisasi gagal.

## 3. Pengguna, Peran, dan Cakupan

| Peran | Kebutuhan utama | Cakupan produk |
|---|---|---|
| `super_admin` | Konfigurasi lintas organisasi, role, pengguna, audit, pengawasan | Lintas organisasi sesuai kebijakan sistem |
| `petani` | Mengelola kebun, pohon, aktivitas, panen, dan laporan sesuai izin | Kebun dalam cakupan akun dan hubungan kepemilikan/penugasan yang berlaku |

Hanya dua role tersebut yang dapat dimiliki akun aplikasi. Pemilik kebun adalah kategori/profil bisnis, bukan role tambahan; pengunjung QR tidak memiliki akun dan hanya dapat melihat data publik whitelist. Role menentukan kapabilitas aplikasi; relasi kepemilikan atau penugasan menentukan hubungan bisnis dan cakupan data. UI tidak menjadi lapisan otorisasi. Server harus menolak akses yang melampaui permission, organisasi, dan territorial scope.

## 4. Ruang Lingkup Fungsional

### 4.1 Autentikasi dan akun

- Pengguna dapat masuk menggunakan identitas akun dan kata sandi; autentikasi mengembalikan sesi/token dan konteks peran/izin yang diperlukan klien.
- Pengguna dapat keluar dan sesi aktif dicabut.
- Untuk panel web `super_admin` dan `petani`, sesi aktif berakhir setelah 15 menit tanpa aktivitas. Jika masih di hari login yang sama, aplikasi dapat memulihkan sesi tanpa username/password melalui status autentikasi harian yang aman. Status harian berakhir pukul 23.59.59 `Asia/Jakarta`; setelah itu pengguna wajib memasukkan kredensial lagi. Logout manual menghapus sesi aktif dan status harian. Detail ada pada [`WEB_LOGIN_SESSION_SPEC.md`](../security/WEB_LOGIN_SESSION_SPEC.md); ini target DRAFT yang belum menggantikan perilaku runtime terverifikasi.
- Pengguna terautentikasi dapat melihat profil, organisasi, role, dan permission yang berlaku.
- Jika akun dinonaktifkan atau dihapus, seluruh token API milik akun tersebut segera tidak berlaku. Percobaan akses setelah itu ditolak.
- Registrasi mandiri hanya membuat akun `petani`. Akun `super_admin` dibuat dan dikelola secara terbatas oleh proses administrasi yang berwenang, tidak melalui registrasi publik.
- Onboarding owner bersifat **account-first**: akun dan profil owner dibuat tanpa memaksa input desa/blok/kebun pada form akun. Pendaftaran kebun dilakukan sesudahnya melalui dashboard dengan lokasi valid.
- Opsi registrasi publik hanya memuat peran serta referensi wilayah yang aman dan relevan; role tidak boleh dipilih melalui manipulasi request.
- Rate limit dan validasi mencegah brute force, duplikasi identitas akun, dan pembuatan akun tidak sah. Pesan gagal tidak membocorkan apakah data sensitif tertentu valid selain pesan yang memang dibutuhkan pengguna.

### 4.2 Organisasi, role, permission, dan pengguna

- Pengguna dengan izin dapat membuat, membaca, memperbarui, dan menonaktifkan/menghapus lunak organisasi serta akun pengguna.
- Super Admin mengelola role dan permission yang dapat ditetapkan; hanya role `super_admin` dan `petani` tersedia. Perlindungan akun Super Admin tetap berlaku.
- Daftar pengguna mendukung pagination, pencarian, serta filter yang relevan seperti role dan status.
- Akses lintas organisasi selalu dibatasi di server. UI menyembunyikan tindakan yang tidak berizin tetapi server tetap memvalidasi semua operasi.
- Perubahan penting dicatat dalam audit trail; akun tidak dapat menghapus dirinya sendiri atau melewati perlindungan akun yang ditetapkan.

### 4.3 Desa, blok, kebun, kepemilikan, dan penugasan

- Sistem mengelola relasi pengelompokan **Desa → Blok → Kebun → Pohon**. Pohon terhubung langsung ke kebun.
- ID Desa, Blok, Kebun, dan Pohon memakai ID acak berbentuk hash yang stabil, terpisah dari kode tampilan dan tidak dibuat dari nama/lokasi/parent.
- Desa memiliki kode wilayah; kode identifikasi pohon ringkas dibentuk dari kode Desa, nomor kebun dalam Desa, nomor pohon, dan kode varietas. Blok/Kebun tidak memerlukan kode input tersendiri. Kode pohon adalah label turunan yang dapat diperbarui saat varietas atau lokasi berubah, bukan ID internal. Format, aturan nomor, dan sumber kode Desa mengikuti [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md).
- Katalog referensi wilayah mencakup Indonesia dan dipilih bertingkat dari database; jangan mengirim seluruh dataset ke browser atau menjadikan daftar wilayah sebagai SQL `ENUM`. Setiap Desa yang mulai digunakan menyediakan minimal 30 Blok awal secara lazy/idempoten, bukan saat seluruh katalog diimpor. Dashboard Admin menampilkan Desa/Blok yang sudah dipakai kebun saja. Halaman operasional menampilkan pencarian dan satu tombol Filter; opsi wilayah di dalamnya hanya berasal dari data terpakai dalam scope Admin. Pemilih Desa Petani hanya menampilkan/mencari nama, sedangkan tabel katalog Admin menampilkan satu Kode Referensi dan jalur parent sebagai Wilayah Administratif. Rincian target ada pada [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](../design/NATIONAL_TERRITORY_CATALOG_SPEC.md) dan [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md).
- Penyederhanaan UX workspace Admin mengikuti [`PRD_ADMIN_WORKSPACE_UX_REDESIGN.md`](PRD_ADMIN_WORKSPACE_UX_REDESIGN.md) dan [`ADMIN_WORKSPACE_UX_DESIGN_SPEC.md`](../design/ADMIN_WORKSPACE_UX_DESIGN_SPEC.md), berstatus `DRAFT`. Rancangan ini mengatur presentasi UI dan tidak mengubah permission, data, atau kontrak API.
- Petani membuat kebun dengan mengisi **Nama Kebun** saja. Kebun langsung tercatat tanpa status Draft dan tanpa nama Desa sementara. Data administratif kanonik, Blok, dan luas diselesaikan melalui fitur **Lengkapi data** yang sudah ada; selama belum lengkap dashboard menandai kebun **Lokasi belum lengkap**. Izin operasi kebun sebelum pelengkapan masih perlu diputuskan; lihat [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../design/FARMER_GARDEN_CREATION_FLOW_SPEC.md).
- Perubahan nama/lokasi/parent tidak mengganti ID internal. Kode identifikasi pohon tampilan mengikuti varietas dan lokasi terbarunya tanpa mengubah relasi atau histori. Duplikasi ditangani berdasarkan identitas administratif yang tersedia, bukan nama Desa saja; kebijakan untuk data belum lengkap dijelaskan pada target spec.
- Desa, blok, dan kebun dapat dibaca/dikelola oleh pengguna yang memiliki izin. Perubahan struktur tidak mengubah ID entitas; perubahan relasi harus dapat ditelusuri.
- Super Admin mengelola master wilayah dan persetujuan perubahan blok. Petani hanya mengakses tindakan wilayah yang diizinkan pada cakupannya; tidak ada role pemerintah desa pada versi ini.
- Form awal kebun Petani hanya meminta nama kebun dan langsung membuat record kebun tanpa status Draft. Tidak ada Desa master yang dibuat dari form awal. **Lengkapi data** mengisi Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok, dan luas m²; patokan/deskripsi opsional. Dashboard menunjukkan lokasi belum lengkap sampai data tersimpan. Pembatasan operasi selama belum lengkap belum diputuskan.
- Luas kebun menggunakan meter persegi (`m²`) untuk penyimpanan, API, dan tampilan. Migrasi nilai lama dari hektare mengalikan nilai hektare dengan 10.000.
- Registrasi Petani account-first: setelah login, Petani membuat kebun dengan nama kebun saja; hierarki wilayah, Blok, dan luas dilengkapi lewat **Lengkapi data**. Kebun segera tercatat dan tidak berstatus Draft.
- Satu kebun dapat mempunyai beberapa owner; seorang owner dapat terhubung ke beberapa kebun. Periode kepemilikan dan persentase aktif tidak boleh menghasilkan total di atas 100% bila persentase digunakan.
- Cakupan kerja Petani dapat ditautkan ke kebun atau blok sesuai aturan akses; hubungan tersebut tidak menambah role aplikasi.
- Profil pemilik dan petani dapat dibuat, dibaca, diperbarui, dan dihapus lunak oleh pengguna berizin. Hubungan profil bisnis ini tidak menggantikan role aplikasi.
- Cakupan kebun/blok dapat dilihat dan dikelola sesuai permission. Petani hanya melihat cakupan yang terkait dengan akunnya.
- Dashboard Petani dan halaman Kebun menampilkan kartu kebun dengan pola yang sama. Jangan tampilkan kode kebun, luas, atau populasi pohon pada kartu; tampilkan nama kebun, konteks desa/blok, dan status kelengkapan yang relevan. Seluruh kartu membuka kebun tanpa tombol buka terpisah.
- Detail kebun menampilkan nama kebun, konteks Desa/Blok, status kelengkapan lokasi, luas m², pemilik aktif, pohon aktif/nonaktif, umur, dan varietas sesuai data yang tersedia. Tidak menampilkan kode kebun. Nilai yang tidak tercatat ditandai “Belum tersedia”.
- Pengguna berizin dapat menambah/mengubah kebun. Penghapusan lunak kebun ditolak saat masih memiliki pohon terdaftar; tidak ada cascade delete diam-diam.
- Form tambah kebun hanya meminta nama kebun. Pemilihan Provinsi/Kabupaten/Kota/Kecamatan/Desa dan Blok dilakukan setelah record tercipta melalui **Lengkapi data**. Kode/nomor Blok dan Kebun tidak diminta atau ditampilkan.
- Aksi Edit dan Hapus kebun berada di halaman detail kebun, bukan kartu daftar, untuk mengurangi salah tekan; izin, konfirmasi, soft delete, dan dependency guard tetap berlaku.

### 4.4 Varietas, pohon, pengukuran, media, dan QR

- Katalog varietas dikelola Super Admin; Petani hanya memilih/melihat informasi varietas yang relevan dari alur pohon.
- Form awal tambah pohon Petani hanya meminta kebun dan varietas. Sistem membuat ID hash internal dan kode identifikasi tampilan secara otomatis; informasi penanaman dilengkapi kemudian melalui **Lengkapi data pohon** di detail pohon. Kode bukan input pengguna.
- Runtime saat ini masih memvalidasi kode pohon legacy. Saat migrasi, ganti input manual dengan pembentukan kode identifikasi target secara otomatis dan rekonsiliasi field lama; form Petani tidak meminta kode.
- Pengguna dapat menambah, melihat, mengubah, dan menghapus lunak pohon dalam kebun yang boleh dikelolanya. Sistem membentuk ID internal stabil dan menghubungkan varietas, tanggal tanam/umur awal, status, foto, serta koordinat bila digunakan.
- Status pohon mengikuti nilai sistem: `active`, `monitoring`, `sick`, `inactive`, `unproductive`, `dead`, `removed`. Ringkasan aktif berarti `active`; status lain tidak disamakan pada tampilan rinci.
- Penghapusan pohon yang memiliki histori pengukuran, aktivitas, atau panen ditolak. UI mengarahkan pengguna mengubah status, tanpa menghapus histori.
- Pengukuran pohon disimpan sebagai histori baru. Setiap pengukuran memuat tanggal dan sekurangnya satu ukuran yang valid; data sebelumnya tidak ditimpa.
- Form pengukuran dapat memuat diameter batang, tinggi, lebar tajuk, waktu pengukuran, pencatat, serta catatan/foto bila tersedia.
- Foto pohon, varietas, dan aktivitas memiliki preview, validasi tipe/ukuran, status upload, serta penghapusan sesuai izin. Foto upload dibatasi dan diproses aman menurut kebijakan penyimpanan yang terverifikasi.
- QR pohon memiliki token publik acak, dapat diaktifkan/dinonaktifkan dan diregenerasi. Sistem dapat menghasilkan QR sebagai SVG/PNG.
- Halaman publik dan API QR hanya menampilkan whitelist yang disetujui; tidak menampilkan PII, koordinat presisi, ID hash internal, kode pohon legacy, atau data operasional privat.
- Riwayat pohon menggabungkan pengukuran, pemupukan, penyemprotan, pembungaan, perkembangan buah, dan panen sesuai izin.

### 4.5 Produk dan aktivitas perkebunan

- Pengguna berizin mengelola kategori dan produk pertanian.
- Data produk mencakup kategori, nama, merek, bahan aktif, satuan, status aktif, dan deskripsi sesuai kebutuhan domain.
- Catatan pemupukan mendukung metode yang tersedia dan satu atau lebih item produk.
- Catatan pemupukan dan penyemprotan memuat produk, metode, dosis, tanggal, dan catatan sesuai jenis kegiatan.
- Catatan pembungaan memakai jumlah bunga dan status yang tersedia; perkembangan buah memakai tahap dan jumlah buah bila field tersebut diaktifkan dalam model produk.
- Catatan aktivitas terhubung dengan target kebun/pohon yang valid sesuai jenis aktivitas dan aturan bisnis.
- Aktivitas disimpan secara historis. UI menghindari pola yang mengesankan rekaman lama ditimpa.
- Foto aktivitas mendukung upload terpisah, status file lokal/server, retry, dan penghapusan yang diizinkan.

### 4.6 Panen dan laporan

- Pengguna berizin mengelola musim panen dengan status lifecycle yang tersedia, sesi panen, dan catatan panen.
- Catatan hasil panen terhubung ke sesi, kebun, dan pohon yang konsisten. Data minimal meliputi jumlah buah dan berat total; grade bersifat opsional bila diaktifkan.
- Rincian per grade divalidasi terhadap total buah dan berat pada record panen.
- Duplikasi catatan untuk pohon/sesi yang sama dicegah oleh validasi bisnis.
- Pengguna dengan izin penjualan dapat mencatat transaksi aktual dari hasil panen. Setiap item menyimpan kuantitas dan satuan `kg` atau `buah` secara terpisah serta harga satuan Rupiah; sistem tidak mengonversi satuan.
- **Revenue bruto** hanya menjumlahkan transaksi berstatus `confirmed`. Draft dan transaksi yang dibatalkan tidak dihitung; angka tidak boleh diestimasi dari berat panen.
- Ruang kerja `/harvest` menyediakan bagian **Penjualan & Revenue** lintas kebun sesuai scope akses pengguna, dengan ringkasan, daftar transaksi, filter kebun/tanggal/status, dan alur pencatatan yang konsisten dengan Dashboard Kebun. Transaksi yang sama harus tampak pada kedua konteks setelah diperbarui.
- Detail kolom tabel, interaksi form, status transaksi, validasi, permission, dan state UI mengacu pada [`HARVEST_SESSION_AND_REVENUE_SPEC.md`](../design/HARVEST_SESSION_AND_REVENUE_SPEC.md). UI tidak menggantikan otorisasi atau scoping API.
- Laporan menyediakan ringkasan hasil dan perbandingan periode menurut dimensi yang tersedia (pohon, kebun, blok, desa, varietas, musim, sesi).
- Ekspor CSV mengikuti filter dan cakupan izin; nilai diekspor disanitasi untuk mencegah formula injection.
- Untuk UI Petani web, Dashboard Petani merangkum jumlah kebun, luas total, jumlah pohon, panen, dan revenue dalam scope akun. Panen dapat dipilih tampil dalam kg atau butir karena keduanya dicatat terpisah. Revenue berformat Rupiah dan bila sumber belum tersedia ditampilkan **Belum tersedia**, bukan Rp0.
- Dashboard Petani dapat menambahkan satu kebun terakhir yang dibuka, aktivitas terbaru lintas kebun dengan nama kebun asal, dan pengingat untuk data kebun/pohon yang benar-benar belum lengkap. Tampilkan pengingat dengan ikon peringatan, label **Perlu tindakan**, dan jumlah jika tersedia; status harus jelas tanpa bergantung pada warna. Jangan membuat pengingat dari kegagalan API atau menutupi ringkasan utama.
- Dashboard Kebun memakai kartu ringkasan bergaya sama, dengan nilai hanya untuk kebun aktif. Dashboard Pohon merangkum semua pohon dalam scope Petani: total, aktif, Sakit/Dipantau, dan data tanam belum lengkap. Daftar mendukung filter kebun, varietas, status, dan kelengkapan data tanam. Kartu pohon menampilkan nama pohon bila tersedia, kebun asal, varietas, status, serta umur/tanggal tanam; tidak menampilkan ID hash. Kode identifikasi ringkas ditampilkan pada detail dan label QR, bukan sebagai pengganti ID. Kartu pohon dengan data tanam belum lengkap ditandai konsisten pada Dashboard Pohon dan Dashboard Kebun. Petani dapat mencetak lembar QR per kebun dari Dashboard Kebun. Ruang kerja Aktivitas/Perawatan menyediakan Penyiraman, Pemupukan, dan Pruning, dengan sasaran per pohon atau per kebun dan filter terkelompok. Penyemprotan, Pembungaan, dan Perkembangan Buah yang sudah ada tetap dipertahankan. Histori perawatan tetap terhubung ke kebun dan pohon bila sasaran pohon. Migrasi ID berdampak pada kontrak sinkronisasi offline Mobile.
- Grouping kebun harus memakai FK `gardens.block_id → blocks.village_id`; Desa dipilih pada alur **Lengkapi data**, bukan dari teks pada form pembuatan kebun. Blok berstatus aktif/terpakai setelah memiliki kebun; Desa muncul di daftar aktif setelah memiliki Blok terpakai.

### 4.7 Aplikasi mobile offline-first dan sinkronisasi

- Aplikasi menginisialisasi driver SQLite sesuai platform sebelum repository dibentuk: native `sqflite` pada Android/iOS dan FFI pada desktop yang didukung. Gagal inisialisasi, buka, baca, atau migrasi adalah error eksplisit; aplikasi tidak boleh mengubahnya menjadi data kosong atau status sukses.
- Target produk memberikan `sync.access` kepada role `petani` untuk bootstrap, push, dan pull data yang berada dalam scope akun/kebunnya. Permission ini tidak mencakup log sinkronisasi global atau data Petani lain.
- Login sukses tetap tidak otomatis berarti sinkronisasi tersedia: backend harus memberikan dan memeriksa `sync.access` serta scope setiap operasi. Runtime saat ini perlu diselaraskan sebelum UI menyatakan sync aktif.
- Bootstrap kosong dengan respons sukses dibedakan dari izin ditolak dan kegagalan database/API. Jika pengguna belum memiliki relasi kepemilikan atau penugasan yang sesuai, tampilkan status “Belum ada kebun dalam cakupan akun” beserta langkah tindak lanjut yang relevan; jangan menyiratkan kebun tidak ada di sistem.
- Setelah snapshot/delta berhasil tersimpan atomik ke SQLite, aplikasi membaca ulang data lokal dan menampilkan jumlah kebun/pohon sesuai scope. Data dari respons yang gagal dipersist tidak dihitung.
- Form pencatatan lapangan, foto, dan antrean dapat digunakan offline.
- Data lokal memiliki status terpisah: **Belum disinkronkan**, **Menyinkronkan**, **Tersinkron**, **Gagal**, **Konflik**, **Izin ditolak**, **Belum ada penugasan/data dalam scope**, serta **Data lokal tidak dapat dibaca**. Teks/ikon menyertai warna agar state dapat dibedakan.
- Sync mengirim operasi offline dengan identitas transaksi stabil/idempotent, menarik perubahan terbaru, memproses pagination/cursor dan tombstone soft-delete, serta menampilkan hasil per item.
- Pull perubahan memakai urutan/cursor yang stabil sehingga pagination tidak menghilangkan atau menggandakan perubahan saat data server terus berubah.
- Kegagalan jaringan, API, SQLite, atau upload tidak menghapus draft, antrean, foto, atau checkpoint valid. Retry tidak boleh membuat transaksi ganda; error harus dapat dicoba ulang dengan tindakan yang jelas.
- Konflik menyajikan status serta pesan server/lokal tanpa menimpa data secara otomatis. Penyelesaian konflik per entitas masih menunggu keputusan eksplisit; produk tidak menjanjikan last-write-wins.
- Pengguna tetap dapat memakai bagian aplikasi yang tidak sedang disinkronkan. Status koneksi dan progres upload dapat dipahami.
- Hasil sinkronisasi dicatat dan dapat ditinjau Super Admin untuk melihat operasi berhasil, gagal, atau konflik.

Kontrak endpoint, hasil kosong, izin, dan sinkronisasi detail ada di [`OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md); skema, migrasi, driver platform, dan failure handling SQLite ada di [`MOBILE_SQLITE_SCHEMA.md`](../database/MOBILE_SQLITE_SCHEMA.md).

### 4.8 Cuaca dan fondasi IoT

- Provider cuaca target adalah Data Prakiraan Cuaca Terbuka BMKG. Integrasi, kode wilayah Desa, endpoint, cache, atribusi, dan batas akses mengikuti [`BMKG_WEATHER_API_SPEC.md`](../design/BMKG_WEATHER_API_SPEC.md). Runtime masih perlu dimigrasikan dari Google ke BMKG.
- Backend memperoleh prakiraan berdasarkan kode wilayah administrasi Desa tingkat IV melalui relasi Kebun → Blok → Desa. Koordinat Desa yang sudah disimpan tetap tersedia untuk peta/lokasi lain, tetapi tidak diperlukan atau dikirim ke provider cuaca.
- Sistem menampilkan prakiraan BMKG selama 3 hari dengan timestamp sumber dan atribusi **Sumber: BMKG**. Jangan menyebut prakiraan sebagai kondisi real-time.
- Jika kode BMKG Desa tidak tersedia atau tidak cocok, UI menyatakan kode wilayah cuaca belum tersedia. Jangan memakai koordinat, GPS perangkat, nama Desa hasil tebakan, atau kode Desa lain sebagai fallback.
- Cache dan frekuensi refresh mengikuti pembaruan BMKG dua kali sehari serta batas 60 request per menit per IP; kegagalan provider tidak boleh menghambat fungsi inti.
- Pengguna berizin dapat mengelola area pemantauan dan perangkat IoT serta melihat telemetri.
- Ingest perangkat-ke-server menggunakan autentikasi mesin dan rate limiting.
- Pembaruan cuaca mengikuti kebutuhan freshness dan batas cache provider; waktu data/pembaruan tersedia bersama kondisi/prakiraan.
- Kendali operasional perangkat fisik dan otomasi irigasi berada di luar cakupan awal.

#### Penempatan cuaca pada UI web Petani

- Dashboard Petani global berfokus pada ringkasan dan akses ke menu **Kebun**; cuaca tidak ditampilkan sebagai data global lintas kebun.
- Setelah memilih kebun, **Dashboard Kebun** menampilkan **Ringkasan & Cuaca** untuk kebun aktif. Nama/lokasi acuan dan waktu pembaruan ditampilkan jika tersedia.
- Cuaca tidak boleh menghalangi penggunaan Pohon, Catatan Kebun, atau Panen saat provider/API gagal.

### 4.9 Audit, soft delete, dan retensi

- Operasi create/update/delete penting dicatat beserta perubahan sebelum/sesudah yang aman; rahasia seperti password/token tidak pernah ditampilkan dalam UI atau audit payload.
- Entitas yang mendukung soft delete dapat dipulihkan/ditinjau melalui fungsi Trash Bin hanya oleh role/permission yang sesuai.
- Job retensi dapat memusnahkan data lunak dan file terkait setelah masa retensi terkonfigurasi, dengan dependency guard dan audit snapshot sesuai kebijakan.
- Pemusnahan permanen mengikuti masa retensi, dependency guard, backup/audit, dan kebijakan organisasi; UI membedakan hapus lunak dari pemusnahan permanen.
- Perubahan/penghapusan tersinkron ke klien melalui tombstone agar salinan lokal tidak terus menampilkan data terhapus.
- Trash Bin hanya untuk `super_admin`; pemulihan dapat dilakukan selama masa retensi. Pemusnahan permanen memeriksa dependensi dan memproses data turunan lebih dahulu; record dengan dependensi tersisa dilewati dan dilaporkan.
- Pemangkasan soft-delete dan pembersihan token autentikasi kedaluwarsa berjalan setiap hari. Proses pemangkasan mengaudit hasil dan membersihkan media terkait sesudah record aman dihapus.
- Audit untuk perubahan, penghapusan, pemulihan, dan pemusnahan permanen hanya terlihat bagi `super_admin`; password, access token, dan token pemulihan disamarkan.

### 4.10 Layanan terjadwal dan operasi pemeliharaan

- Pembaruan cuaca memakai cache/scheduler yang menghormati pembaruan BMKG dua kali sehari dan batas request provider; hindari pemanggilan berulang dari render/polling UI.
- Pemangkasan data soft-delete melewati retensi dan pembersihan token kedaluwarsa dijalankan setiap hari.
- Pengelolaan token QR global dan kode Desa (setelah format diputuskan) dapat dijalankan admin berwenang bila diperlukan. Cetak lembar QR per kebun tersedia bagi Petani di Dashboard Kebun. Kode identifikasi pohon dibentuk dari data pohon/lokasi dan bukan operasi regenerasi massal.
- Pekerjaan terjadwal/operasi manual yang gagal harus meninggalkan log operasional dan tidak menghapus record yang dependency guard-nya gagal.

### 4.11 Alur bisnis utama

1. **Registrasi dan pendaftaran kebun:** Petani membuat akun dan profil → menerima sesi/token → masuk ke dashboard → **Daftarkan kebun** dengan nama Kebun saja → kebun langsung tercatat dengan lokasi belum lengkap → **Lengkapi data** dengan wilayah kanonik, Blok, dan luas m². Izin penggunaan fitur operasional saat lokasi belum lengkap mengikuti keputusan produk yang masih terbuka.
2. **Pengelolaan blok:** Super Admin menambah atau mengubah blok; Petani melihat dan menggunakan blok yang tersedia dalam cakupannya.
3. **Struktur wilayah dan pohon:** buat/pilih desa → ID hash internal dibuat → lengkapi kode dan konteks administrasi Desa bila tersedia → gunakan Blok sebagai pengelompokan → buat Kebun dan hubungan owner/pekerja → tambah Pohon dan varietas dengan ID hash internal, kode identifikasi tampilan otomatis, serta token QR. Perubahan parent tidak mengganti ID; kode pohon tampilan mengikuti aturan pada `ID_AND_TERRITORY_CODE_SPEC.md`.
4. **Pemindaian QR:** pindai QR → buka halaman/endpoint publik → cari pohon dengan token → tampilkan field whitelist saja. Token nonaktif/tidak dikenal menampilkan pesan netral.
5. **Pengukuran dan aktivitas:** pilih kebun/pohon → isi pengukuran atau jenis aktivitas → tambahkan produk/dosis/foto sesuai jenis → simpan sebagai histori baru → buka histori dari detail pohon/API.
6. **Panen:** buat/pilih musim kebun → buat sesi → catat hasil tiap pohon → validasi jumlah/berat/grade dan duplikasi → pengguna berizin melihat ringkasan, perbandingan, atau ekspor.
7. **Kerja offline:** Petani mengunduh snapshot sesuai scope → mencatat data/foto di perangkat → mengirim batch saat online → menerima hasil per item → menarik perubahan/tombstone → Super Admin meninjau log sync.
8. **Cuaca dan telemetri:** backend mengambil prakiraan BMKG berdasarkan kode Desa dari kebun aktif → pengguna berizin melihat prakiraan tingkat Desa; perangkat IoT aktif mengirim telemetri dengan autentikasi mesin → server memvalidasi rate dan menyimpan data.
9. **Audit:** pengguna menjalankan aksi bisnis → sistem merekam aktor, aksi, dan perubahan yang aman → pemulihan/pemusnahan/retensi juga diaudit → hanya super admin dapat membaca log sesuai rancangan role.
10. **Trash dan retensi:** hapus lunak → item muncul pada Trash Bin super admin → pulihkan dalam retensi atau minta pemusnahan → dependency guard memeriksa anak → proses terjadwal memusnahkan data yang aman serta membersihkan media terkait.

#### Alur UI web Petani yang disetujui

```text
Dashboard
├── Kebun
│   ├── Dashboard Kebun
│   └── Daftar Kebun
├── Pohon
│   ├── Dashboard Pohon
│   └── Daftar Pohon
├── Aktivitas/Perawatan
└── Panen
```

- Seluruh data operasional dalam Dashboard Kebun menggunakan kebun terpilih sebagai konteks tetap; detail pohon memperlihatkan kebun asal.
- Setiap jenis pada Catatan Kebun adalah pilihan dalam satu tujuan UI dan menggunakan form/validasi sesuai jenis.
- QR diakses dari Detail Pohon. Petani juga dapat mencetak lembar label QR untuk semua pohon dalam satu kebun dari Dashboard Kebun; akses dibatasi ke kebun dalam scope akun. Jalur cetak label satu pohon, massal Admin, dan per kebun Petani menyediakan pilihan kertas A3, A3+, A4, atau A5, dengan orientasi halaman awal otomatis untuk kapasitas terbanyak. Kartu ID-1 landscape tetap pada ukuran fisik 85,60 × 53,98 mm, disusun tanpa jarak antarlabel (gutter 0 mm), memakai satu garis potong tipis bersama, dan mempertahankan skala 100%. Kode target disusun dua baris di kanan QR: awalan 1–3 huruf pada baris atas dan nomor urut 2 digit (`01–99`) pada baris bawah. Rancangan modul QR lebih tebal untuk outdoor masih DRAFT: matriks/token tidak boleh diubah, quiet zone tetap utuh, dan desain harus lulus uji scan hasil cetak sebelum disetujui. Preview menunjukkan orientasi, kapasitas per halaman, serta total halaman. Area non-cetak printer boleh menyisakan margin di tepi lembar; jangan mengecilkan kartu untuk menghilangkannya. Panen mengelompokkan sesi/catatan dan laporan di dalam konteks kebun.
- Spesifikasi ini hanya mengubah target UI web Petani. UI Super Admin tidak termasuk revisi ini.
- Status sinkronisasi personal hanya tersedia setelah backend menyelaraskan permission `sync.access`; UI tidak menampilkan log global kepada Petani.

Alur penolakan permohonan penambahan blok pada butir 2 memiliki konflik dengan aturan bisnis terverifikasi: inventaris terbaru meminta record dihapus permanen, sedangkan perilaku proyek yang terverifikasi men-soft-delete record pending. Keputusan final dicatat sebelum implementasi.

### 4.12 Struktur menu panel admin

1. **Wilayah & Kepemilikan:** Desa, Blok, Kebun, Pemilik, Petani, dan cakupan kebun.
2. **Pohon & Varietas:** Varietas Durian, Pohon Durian, Pengukuran Pohon, QR Code.
3. **Produk & Aktivitas:** Kategori Produk, Produk Pertanian, Pemupukan, Penyemprotan, Pembungaan, Perkembangan Buah.
4. **Panen:** Musim Panen, Sesi Panen, Hasil Panen, Laporan.
5. **Sistem & Audit:** Organisasi, Pengguna, Role/Permission, Audit Log, Log Sinkronisasi, Trash Bin.

Menu hanya tampil sesuai role/permission. Cuaca dan IoT diletakkan pada konteks dashboard/monitoring sesuai ketersediaan dan izin; bukan menu kendali perangkat.

## 5. Prinsip Pengalaman Produk

- Sederhana dan bertahap; satu tujuan utama per layar.
- Gunakan konteks yang sudah diketahui agar tidak mengulang input.
- Form hanya meminta field relevan; nilai opsional tidak menghambat tugas.
- Tampilkan progres yang benar dan bermakna; bedakan akun selesai dari kebun selesai, serta simpan lokal dari server sukses.
- Beri validasi dekat field dan pertahankan isian saat gagal.
- Tampilkan keberhasilan eksplisit setelah server mengonfirmasi.
- Gunakan bahasa Indonesia yang sederhana, ukuran teks nyaman, dan kontrol sentuh besar.
- Hindari information overload, animasi berlebihan, warna mencolok, serta dashboard dekoratif.

## 6. Kualitas, Keamanan, dan Aksesibilitas

- Otorisasi backend berlaku untuk list, detail, create, update, delete, export, QR management, sync, audit, dan media.
- Isolasi organisasi dan territorial scope tidak boleh bisa ditembus melalui perubahan URL, filter, ID, request ulang, maupun sync.
- Data sensitif dilindungi dalam transit dan penyimpanan; token tidak ditampilkan pada layar publik.
- Hasil list memakai pagination dan pencarian yang dibatasi scope. Dashboard/report konsisten dengan sumber.
- Target performa API P95 ≤ 800 ms pada endpoint/beban uji yang disepakati PRD dasar; harus dibuktikan dengan pengujian.
- Antarmuka mengikuti target WCAG 2.2 AA, termasuk kontras, keyboard, label screen reader, skala teks, dan state yang tidak hanya dibedakan oleh warna.
- Web responsif; mobile mendukung sinyal terbatas dan penggunaan lapangan.
- Rilis tidak boleh merusak data, histori, idempotency, atau kompatibilitas klien mobile yang sudah dipakai.

## 7. Di Luar Cakupan

- Pembukuan keuangan lengkap, payroll, marketplace, inventori komersial lengkap.
- Prediksi hasil panen dengan AI.
- Kontrol perangkat IoT dan penyiraman otomatis.
- Kebijakan legal bukti kepemilikan yang belum ditetapkan.
- Penyelesaian konflik sinkronisasi universal yang belum disepakati per jenis data.

## 8. Indikator Keberhasilan

- Pengguna menyelesaikan tugas utama tanpa bantuan teknis berulang.
- Rekaman dapat ditelusuri menurut organisasi, desa, blok, kebun, pohon, pelaku, dan periode.
- Owner hanya mengakses kebun yang memiliki relasi kepemilikan aktif.
- Data lapangan tetap tersimpan offline dan sinkron dengan hasil per item yang benar.
- Tidak ada duplikasi akibat retry atau akses di luar izin.
- Ringkasan dashboard/laporan sesuai data sumber dan cakupan akun.
- QR publik hanya memuat informasi yang diizinkan.
- Tidak ada regresi kritis terhadap data atau kompatibilitas aplikasi.

## 9. Kriteria Penerimaan Produk

- [ ] Setiap modul dalam bagian 4 memiliki alur yang dapat dilakukan role berizin dan ditolak aman bagi role tanpa izin.
- [ ] Hierarki wilayah, kepemilikan, penugasan, serta isolasi organisasi konsisten pada web, API, mobile, laporan, dan sync.
- [ ] Histori pengukuran, aktivitas, dan panen tetap dapat ditelusuri setelah pembaruan data.
- [ ] Pendaftaran owner dapat diselesaikan account-first; kebun baru baru dinyatakan selesai setelah lokasi dan data kebun disimpan.
- [ ] Daftar/detail kebun menampilkan data yang tersedia dan tidak mengarang nilai yang kosong.
- [ ] Pohon, QR, foto, aktivitas, panen, cuaca, audit, dan soft delete mengikuti batas keamanan/retensi.
- [ ] QR publik tidak mengungkapkan PII atau koordinat presisi.
- [ ] Mobile dapat menyimpan catatan/foto offline, retry dengan aman, dan menyajikan konflik/kegagalan per item.
- [ ] Android/iOS membuka database melalui `sqflite` native; desktop yang didukung menginisialisasi FFI sebelum akses database.
- [ ] Bootstrap dan query SQLite yang gagal tidak pernah tampil sebagai daftar kosong atau sinkronisasi sukses; UI membedakan error DB/API, `403`, scope kosong, sukses, dan konflik.
- [ ] Snapshot kebun dan pohon baru dihitung setelah transaksi SQLite berhasil dan dashboard membaca ulang data lokal.
- [ ] Laporan/ekspor mematuhi filter, sanitasi, dan cakupan izin.
- [ ] Dashboard menunjukkan jumlah desa/blok/kebun/pohon/Petani, tren berat panen, catatan panen terbaru, dan status sync sesuai scope Super Admin atau Petani.
- [ ] Nonaktif/hapus akun mencabut token API; akses berikutnya ditolak.
- [ ] Pengajuan blok menampilkan status dan akibat persetujuan/penolakan yang konsisten dengan aturan bisnis final.
- [ ] Kode Desa tersedia sesuai sumber/format yang disetujui; ID hash tidak ditampilkan, dan QR memakai token terpisah dengan hasil operasi yang dapat ditinjau.
- [ ] Trash Bin tersedia hanya bagi super admin; restore/purge mengikuti retensi dan dependency guard.
- [ ] Cuaca, prune record, dan prune token berjalan pada jadwal yang disepakati serta memiliki log hasil.
- [ ] UI mendukung light/dark mode, mobile/desktop, ukuran teks besar, keyboard, dan screen reader.

## 10. Ketergantungan dan Hal yang Perlu Dipastikan

1. Inventaris fungsi diberikan sebagai snapshot produk, tetapi belum seluruh butir diperiksa terhadap source runtime pada commit yang sama. Audit silang API, schema, permission, dan sync diperlukan sebelum `VERIFIED`.
2. PRD dasar menandai akses login owner sebagai perlu konfirmasi; account-first/self-registration owner pada dokumen ini mengikuti permintaan terbaru dan perlu disahkan sebagai perubahan PRD.
3. Pemilihan apakah semua status pohon non-`active` masuk hitungan “nonaktif” perlu konsisten dengan aturan laporan.
4. Kebijakan penyelesaian konflik harus disepakati per entitas sebelum kontrak sync diterapkan pada implementasi baru.
5. `sync.access` adalah target permission produk untuk Petani, tetapi runtime masih perlu diselaraskan. Verifikasi authorization server sebelum rilis; scope kebun tetap harus dibatasi di backend. Catatan ini tidak menyatakan fitur sinkronisasi sudah aktif.
6. Konfirmasi build dan registrasi plugin pada perangkat Android/iOS fisik; dokumen skema menjelaskan konfigurasi platform, tetapi audit perangkat belum dilakukan.
7. Provider cuaca target telah diputuskan BMKG; migrasi runtime dan pemetaan kode wilayah Desa tetap perlu dilakukan. Deployment/domain, batas media, dan retensi final mengikuti keputusan pemilik produk dan keamanan.
8. Perubahan lintas auth, RBAC, database, API, dan sync memerlukan Impact Analysis, security review, migration/rollback plan, serta persetujuan sesuai change management sebelum coding.
9. **Konflik aturan blok:** inventaris terbaru menyebut record pengajuan penambahan blok dihapus permanen saat ditolak; [`BUSINESS_RULES.md`](./BUSINESS_RULES.md) yang terverifikasi menyebut soft delete. Pilih perilaku final dan perbarui dokumen aturan bisnis setelah disetujui.

## 11. Pemetaan Inventaris Fungsi

| Kelompok inventaris | Bagian PRD |
|---|---|
| Auth, RBAC, organisasi, pengguna | 4.1–4.2 |
| Desa, blok, kebun, owner, farmer, assignments | 4.3 |
| Varietas, pohon, pengukuran, foto, QR | 4.4 |
| Produk dan aktivitas | 4.5 |
| Musim/sesi/record panen dan laporan | 4.6 |
| Dashboard dan summary | 4.6 |
| Bootstrap, delta sync, push, tombstone, log | 4.7 |
| Cuaca dan IoT | 4.8 |
| Audit, soft delete, trash, retention | 4.9 |
| Layanan terjadwal dan operasi manual | 4.10 |
| Alur utama end-to-end | 4.11 |
| Menu admin | 4.12 |
