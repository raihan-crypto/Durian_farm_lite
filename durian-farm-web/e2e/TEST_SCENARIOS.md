# Skenario E2E Web Durian Farm

Status: rancangan cakupan web untuk otomatisasi Playwright.

Dokumen ini hanya mencakup aplikasi web yang dijalankan di browser: halaman publik, workspace Petani, workspace Super Admin, serta integrasi browser web dengan API yang dipakai aplikasi. API dan database khusus pengujian diperlukan untuk memeriksa simpan/baca data end-to-end, tetapi pengujian langsung backend di luar alur web bukan cakupan dokumen ini.

Aplikasi Flutter, emulator, pengujian perangkat mobile, serta alur IoT/sinkronisasi offline bukan cakupan saat ini. Fitur web yang menampilkan informasi seperti Log Sinkronisasi tetap diuji sebagai halaman web. Jangan gunakan akun atau database produksi. Data setiap run harus dapat dibuat ulang dan dibersihkan dengan aman.

## Aturan umum lulus

- Aksi pengguna menghasilkan tampilan atau perubahan data yang diharapkan, bukan hanya halaman berhasil dibuka.
- Data yang disimpan muncul kembali setelah halaman dimuat ulang dan tetap berada pada kebun/pengguna yang benar.
- Validasi input yang tidak sah tampil di formulir; kegagalan API tidak menghapus input yang sudah diisi.
- Navigasi langsung ke URL dan navigasi melalui menu menerapkan autentikasi serta izin peran yang sama.
- Skenario yang mengubah data menggunakan record unik per run dan melakukan cleanup hanya pada database pengujian.

## Data dan peran pengujian

- **Petani baru**: dibuat melalui formulir registrasi; peran registrasi web adalah `petani`.
- **Petani dengan data awal**: akun uji yang mempunyai kebun, pohon, dan data operasional yang dibutuhkan skenario.
- **Super admin**: akun uji dengan izin admin yang sesuai. Kredensial diberikan melalui environment/secret lokal, bukan ditulis di dokumen atau repository.
- Siapkan data referensi wilayah, varietas, produk, musim panen, serta relasi kebun dan pohon sesuai kontrak API yang aktif.
- Jalankan suite dengan backend aktif dan database test terisolasi. Jika backend tidak tersedia, tandai skenario integrasi sebagai terblokir, bukan lulus.

## A. Halaman publik, akun, dan sesi

| ID | Skenario | Hasil yang harus diperiksa |
|---|---|---|
| PUB-01 | Buka beranda | Judul, konten utama, tautan Masuk/Daftar, dan navigasi tampil serta dapat digunakan. |
| PUB-02 | Buka halaman publik melalui token/QR pohon | Halaman publik memuat pohon yang sesuai token; token tidak valid memberi keadaan tidak ditemukan yang aman. |
| AUTH-01 | Registrasi petani dengan data valid | Akun tersimpan sebagai petani, sesi terbentuk, lalu pengguna diarahkan ke dashboard. |
| AUTH-02 | Kirim registrasi kosong atau email tidak valid | Form menolak kiriman dan menampilkan validasi pada field yang tepat. |
| AUTH-03 | Kata sandi kurang dari batas minimum atau konfirmasi berbeda | Registrasi ditolak dengan pesan validasi; akun tidak tercipta. |
| AUTH-04 | Registrasi memakai email yang sudah terdaftar | API menolak duplikasi dan halaman memberi pesan yang bisa dipahami. |
| AUTH-05 | Masuk dengan kredensial valid sebagai petani | Pengguna masuk ke workspace petani dan sesi bertahan setelah reload. |
| AUTH-06 | Masuk dengan kredensial salah | Pengguna tetap di halaman masuk, mendapat pesan gagal, dan tidak memperoleh sesi. |
| AUTH-07 | Toggle tampil/sembunyikan kata sandi dan tema | Nilai input berganti tipe; kontrol bisa dipakai dengan keyboard dan label aksesibel. |
| AUTH-08 | Akses route workspace tanpa login | Route terlindungi mengarahkan pengguna ke halaman masuk. |
| AUTH-09 | Keluar dari akun lalu buka route sebelumnya | Sesi dihapus dan route terlindungi kembali meminta autentikasi. |
| AUTH-10 | Petani mencoba route super-admin, baik lewat URL maupun menu | Akses ditolak/diarahkan sesuai aturan aplikasi; data admin tidak terlihat. |

## B. Workspace petani

| ID | Skenario | Hasil yang harus diperiksa |
|---|---|---|
| PET-01 | Buka dashboard petani | Ringkasan dan kebun milik petani tampil tanpa data milik akun lain. |
| PET-02 | Buka daftar kebun dan filter/cari jika tersedia | Daftar hanya berisi kebun yang dapat diakses; filter mengubah hasil dengan benar. |
| PET-03 | Buka detail kebun dan pindah tab dashboard, pohon, catatan, panen | Kebun aktif dan tab sesuai; reload mempertahankan tab/URL yang didukung. |
| PET-04 | Buat atau ubah kebun melalui alur yang tersedia bagi petani | Field wajib divalidasi; perubahan tersimpan dan terlihat pada daftar/detail. |
| PET-05 | Lihat daftar pohon kebun dan detail pohon | Identitas pohon serta relasi kebun konsisten; tautan detail membuka pohon yang dipilih. |
| PET-06 | Catat atau ubah pengukuran pohon | Nilai tidak valid ditolak; pengukuran valid tersimpan pada pohon yang benar dan tampil kembali. |
| PET-07 | Buka aktivitas/perawatan dan catatan kebun | Daftar serta filter menampilkan aktivitas sesuai cakupan kebun dan jenisnya. |
| PET-08 | Catat pemupukan | Data produk/dosis/tanggal yang diwajibkan divalidasi; aktivitas tersimpan dan muncul di riwayat. |
| PET-09 | Catat penyemprotan | Data yang diwajibkan divalidasi; aktivitas tersimpan dan muncul di riwayat. |
| PET-10 | Catat pembungaan/perkembangan buah | Tahap/tanggal yang dipilih tersimpan pada kebun atau pohon yang tepat sesuai form. |
| PET-11 | Buka musim panen, sesi panen, dan laporan panen | Periode dan ringkasan sesuai data yang tersedia; navigasi antartab bekerja. |
| PET-12 | Catat hasil panen per pohon/grade bila form tersedia | Jumlah dan satuan divalidasi; hasil masuk ke sesi yang dipilih dan ringkasan diperbarui. |
| PET-13 | Ubah atau hapus record operasional yang diizinkan | Konfirmasi dan izin diterapkan; daftar/ringkasan ikut diperbarui. |
| PET-14 | Coba membuka data milik petani lain dengan mengganti ID URL | Data lintas pemilik tidak bocor dan akses ditolak oleh UI/API. |

## C. Workspace super admin

| ID | Skenario | Hasil yang harus diperiksa |
|---|---|---|
| ADM-01 | Masuk sebagai super admin dan buka dashboard | Navigasi admin muncul sesuai izin; data ringkasan berhasil dimuat. |
| ADM-02 | Kelola wilayah: desa dan blok | Daftar/detail tampil; buat/ubah/cari mengikuti validasi dan relasi wilayah. |
| ADM-03 | Kelola kebun | Buat, lihat detail, ubah, filter, dan penghapusan mengikuti aturan dependensi yang berlaku. |
| ADM-04 | Kelola pohon dan pengukuran | Buat/ubah pohon serta pengukuran tersimpan pada kebun yang benar; pencarian/filter bekerja. |
| ADM-05 | Kelola varietas | Data varietas dapat dilihat dan dikelola sesuai izin; validasi mencegah data tidak sah. |
| ADM-06 | Kelola produk pertanian | Tambah/ubah produk atau kategori sesuai alur; data tersedia pada formulir aktivitas yang relevan. |
| ADM-07 | Pusat QR | Buat/lihat/unduh QR sesuai pilihan pohon; QR mengarah ke pohon yang benar. |
| ADM-08 | Kelola aktivitas dan perawatan | Jenis pemupukan, penyemprotan, pembungaan/perkembangan buah dapat dicari dan detailnya konsisten. |
| ADM-09 | Kelola musim, sesi, dan laporan panen | Alur panen dapat dibuka; data dan agregat sesuai record uji. |
| ADM-10 | Kelola data/profil petani dan kepemilikan | Pencarian dan detail petani bekerja; perubahan kepemilikan mengikuti aturan izin dan tercermin pada akses terkait. |
| ADM-11 | Pengguna & akses | Daftar pengguna/role tampil; operasi yang tersedia mengikuti izin dan penetapan role efektif setelah sesi/refresh yang ditentukan aplikasi. |
| ADM-12 | Audit Log | Aksi administratif uji tercatat dengan aktor, waktu, dan jenis aksi yang sesuai. |
| ADM-13 | Log Sinkronisasi | Halaman dapat memuat dan memfilter log; keadaan kosong/error ditangani dengan benar. |
| ADM-14 | Pusat Data Terhapus | Record uji yang dihapus tampil sesuai kebijakan; pemulihan mengembalikan record dan relasinya. Hindari uji hapus permanen kecuali tersedia fixture khusus yang aman. |
| ADM-15 | Monitoring | Ringkasan/status monitoring dimuat; keadaan kosong dan kegagalan API ditampilkan tanpa merusak navigasi. |

## D. Navigasi, aksesibilitas, dan kegagalan layanan

| ID | Skenario | Hasil yang harus diperiksa |
|---|---|---|
| UI-01 | Periksa semua tautan sidebar admin dan petani | Setiap menu membuka halaman yang benar; menu yang tidak diizinkan tidak tampil. |
| UI-02 | Buka setiap route utama langsung melalui URL | Route memuat halaman yang sesuai atau guard akses yang sesuai; tidak ada halaman kosong/crash. |
| UI-03 | Jalankan axe pada beranda, login, registrasi, dashboard, dan halaman utama per modul | Tidak ada pelanggaran aksesibilitas serius/kritis yang belum ditangani; pengecualian harus diberi alasan spesifik. |
| UI-04 | Uji ukuran viewport desktop dan ponsel pada alur utama | Kontrol penting tetap dapat dicapai dan formulir tidak terpotong. |
| ERR-01 | API mengembalikan validasi 422 pada submit | Pesan dipetakan ke field; nilai formulir tetap ada dan pengguna dapat memperbaikinya. |
| ERR-02 | API tidak tersedia atau timeout | Pesan kegagalan tampil, UI tidak mengaku data tersimpan, dan retry tidak menggandakan record. |
| ERR-03 | API mengembalikan 401/403 | Sesi/izin ditangani sesuai kebijakan; data terlindungi tidak ditampilkan. |
| ERR-04 | Daftar kosong, loading lama, atau respons gagal | Empty state, indikator loading, dan error state tampil; pengguna tetap bisa menavigasi. |

## Urutan implementasi tes

1. Pastikan fixture dan reset database test tersedia, serta sediakan akun petani dan super admin melalui secret lokal/CI.
2. Otomatiskan AUTH-01 sampai AUTH-10 dan guard route terlebih dahulu.
3. Otomatiskan satu happy path lintas modul untuk petani, lalu satu happy path admin yang membuat data prasyarat dan memverifikasi hasilnya.
4. Tambahkan validasi, izin negatif, relasi data, error API, dan pemeriksaan axe.
5. Jalankan suite di Chromium lokal dan CI. Catat skenario yang terblokir karena API/fixture belum tersedia; jangan dihitung lulus.

## Catatan cakupan

Daftar ini mencakup semua route dan kelompok menu yang ditemukan di web saat dokumen dibuat. Kedalaman operasi CRUD dan ekspektasi bisnis per field harus diselaraskan dengan kontrak API serta aturan bisnis terverifikasi sebelum tes rinci ditulis. Tidak ada tes yang boleh menghapus data di luar database khusus pengujian.

## Skenario rinci untuk penulisan tes

Bagian ini mengubah peta cakupan di atas menjadi prosedur yang dapat diterjemahkan ke tes Playwright. Setiap `WEB-*` adalah satu tes atau satu rangkaian tes terkait. Assertion numerik memakai fixture yang disiapkan tes, bukan angka yang dikunci dari data lokal.

### Fixture bersama

Gunakan `RUN_ID` acak per eksekusi, misalnya timestamp + suffix acak, agar tes yang berjalan paralel tidak berbenturan.

- `PETANI_A`: akun petani yang memiliki dua kebun; Kebun A lengkap dan memiliki dua pohon, musim/sesi panen, pengukuran, aktivitas, dan penjualan; Kebun B baru dibuat dan lokasinya belum lengkap.
- `PETANI_B`: akun petani terpisah dengan satu kebun dan pohon yang tidak boleh terlihat oleh `PETANI_A`.
- `ADMIN`: akun `super_admin` uji dengan permission yang diperlukan untuk panel administrasi. Role `super_admin` tidak boleh dibuat lewat registrasi publik.
- Master: desa dan blok aktif, satu varietas, kategori/produk aktif, serta satu data referensi yang tidak aktif untuk pengujian filter.
- Semua nama/email record uji memuat `RUN_ID`; uang, tanggal, kilogram, jumlah buah, dan luas memakai nilai fixture yang diketahui tes.
- Sediakan reset database test sebelum suite dan cleanup setelahnya. Purge hanya boleh menyasar record yang dibuat suite pada database test disposable.

### WEB-AUTH — registrasi, sesi, dan akses

#### WEB-AUTH-01 — Registrasi akun petani yang valid

**Prasyarat:** email unik `petani-${RUN_ID}@example.test`; pengguna belum login.

1. Buka `/register` dan pastikan form registrasi tampil.
2. Isi nama dengan spasi di awal/akhir, email unik, nomor telepon opsional, kata sandi valid minimal 8 karakter, dan konfirmasi yang sama.
3. Kirim form.
4. Pastikan trim nama/email diterapkan, tidak ada pesan error, lalu aplikasi menuju dashboard.
5. Muat ulang halaman dan pastikan sesi petani tetap aktif.
6. Buka Pengaturan/identitas akun bila tersedia; verifikasi role akun adalah `petani`.

**Lulus bila:** akun tersimpan sekali, autentikasi berhasil, role tidak bisa dipilih menjadi admin, dan dashboard menampilkan scope akun baru.

#### WEB-AUTH-02 — Validasi registrasi di sisi web

1. Buka `/register`, kirim form kosong.
2. Periksa pesan nama wajib, email valid, kata sandi minimum, dan konfirmasi cocok; pastikan fokus pindah ke field invalid pertama.
3. Isi nama, email tanpa format valid, kata sandi 7 karakter, dan konfirmasi berbeda; kirim lagi.
4. Pastikan setiap pesan validasi terkait dengan field yang salah dan nilai yang sudah benar tetap terisi.
5. Lengkapi form dan kirim; pastikan validasi hilang setelah berhasil.

**Lulus bila:** tidak ada request pembuatan akun pada submit invalid; satu akun saja dibuat setelah submit valid.

#### WEB-AUTH-03 — Duplikasi email dan kegagalan API registrasi

1. Daftarkan akun dengan email fixture yang sudah ada.
2. Pastikan aplikasi menampilkan kegagalan yang mudah dipahami dan tidak menganggap akun baru berhasil dibuat.
3. Ulangi dengan API dimatikan/di-mock gagal koneksi; pastikan input tidak hilang dan tombol dapat dicoba kembali.
4. Pastikan retry setelah API pulih tidak menghasilkan dua akun.

#### WEB-AUTH-04 — Login berhasil/gagal, password toggle, dan logout

1. Login sebagai `PETANI_A` memakai kata sandi benar; pastikan masuk ke dashboard petani.
2. Logout; pastikan sesi dicabut dan kembali ke halaman publik/login.
3. Login dengan email benar dan kata sandi salah; pastikan tetap guest, pesan gagal tampil, dan route terlindungi tidak terbuka.
4. Pada form login, toggle tampil/sembunyikan kata sandi; verifikasi tipe input berubah tanpa mengubah nilainya.
5. Login sebagai `ADMIN`; pastikan sidebar/halaman admin hanya muncul untuk sesi admin.
6. Logout dan gunakan tombol Back serta buka URL `/admin/roles`; pastikan konten terlindungi tidak tersaji dari cache.

#### WEB-AUTH-05 — Proteksi semua route berdasarkan sesi dan role

1. Sebagai guest, akses langsung `/dashboard`, `/gardens`, `/trees`, `/activities`, `/harvest`, `/admin/roles`, `/admin/audit`, dan `/admin/trash`.
2. Pastikan setiap route terlindungi mengarahkan ke login atau menampilkan penolakan sesuai implementasi.
3. Login sebagai petani; buka `/admin/roles`, `/admin/audit`, `/admin/sync`, `/admin/trash`, `/villages`, dan `/qr-codes` melalui URL langsung.
4. Pastikan route yang tidak diizinkan tidak mengungkap isi data; cek juga menu tidak menampilkan tujuan yang dilarang.
5. Login sebagai admin dan ulangi route yang memang berada dalam cakupan izinnya.

**Lulus bila:** pemeriksaan UI dan API konsisten; mengganti URL/ID tidak melewati izin atau scope pemilik.

### WEB-PET-DASH — dashboard dan navigasi petani

#### WEB-PET-01 — Ringkasan dashboard sesuai data fixture

1. Login sebagai `PETANI_A` dan buka `/dashboard`.
2. Verifikasi angka jumlah kebun, luas, pohon, panen, serta revenue dihitung dari data A saja; bandingkan dengan agregat fixture.
3. Ganti satuan panen kg/butir bila kontrol tersedia; pastikan nilai beralih ke kolom yang sesuai, bukan konversi buatan.
4. Pastikan revenue yang tidak disediakan API tampil sebagai “Belum tersedia”, bukan nol.
5. Klik kartu kebun dan aktivitas terakhir; pastikan membuka kebun/aktivitas asal yang benar.
6. Klik refresh dashboard; pastikan data termuat ulang dan tidak terduplikasi.

#### WEB-PET-02 — pencarian, keadaan kosong, dan pengingat

1. Cari nama kebun A; pastikan hanya hasil cocok muncul.
2. Cari istilah yang tidak cocok; pastikan empty state tampil.
3. Hapus pencarian; daftar kembali normal.
4. Pastikan pengingat data belum lengkap mengarah ke form kebun/pohon yang tepat.
5. Simulasikan API pengingat gagal; pastikan kegagalan tidak ditampilkan sebagai kekurangan data.

#### WEB-PET-03 — navigasi/sidebar dan sinkronisasi personal

1. Klik semua menu petani yang tampil: Kebun, Pohon, Aktivitas/Perawatan, Panen, dan tautan konteks Kebun Aktif.
2. Pastikan URL, judul, tab aktif, dan kebun konteks sesuai tujuan.
3. Buka/ciutkan menu samping dan pastikan nama menu tetap dapat diakses.
4. Jika kontrol sinkronisasi personal tampil dan permission mendukungnya, jalankan sekali; verifikasi status mulai, hasil sukses/gagal, serta tidak ada data lintas kebun. Jika kontrol memang tidak aktif menurut permission, pastikan tidak tampil dan catat sebagai skip berbasis izin.

### WEB-PET-GARDEN — kebun petani

#### WEB-PET-04 — daftar dan pembuatan kebun

1. Buka menu Kebun dan verifikasi hanya kebun dalam scope `PETANI_A` yang tampil.
2. Cari Kebun A berdasarkan nama, desa, dan blok; verifikasi filter; reset pencarian.
3. Klik **Daftarkan kebun**; isi nama `${RUN_ID} Kebun Baru` saja sesuai alur account-first.
4. Simpan; pastikan kebun muncul dengan status lokasi belum lengkap dan tidak ada desa/blok sementara yang dibuat.
5. Reload daftar dan pastikan record tetap ada tepat satu kali.
6. Coba input nama kosong; pastikan tidak tersimpan dan error ditampilkan.

#### WEB-PET-05 — lengkapi data lokasi kebun bertingkat

1. Buka detail Kebun Baru lalu **Lengkapi data**.
2. Pilih Provinsi, Kabupaten/Kota, Kecamatan, Desa, lalu Blok yang tersedia; pastikan pilihan tingkat bawah mengikuti parent yang dipilih.
3. Isi luas dalam m² dengan nilai fixture; isi patokan/deskripsi opsional jika tersedia.
4. Simpan; pastikan lokasi, blok, luas, dan status kelengkapan tampil pada detail/dashboard.
5. Ubah pilihan parent setelah memilih blok; pastikan blok lama dibersihkan atau divalidasi sehingga tidak dapat tersimpan pada desa yang berbeda.
6. Coba simpan tanpa field wajib dan dengan luas negatif/nilai nonangka; pastikan ditolak.
7. Reload dan pastikan nilai tersimpan konsisten.

**Catatan:** izin operasi pada kebun dengan lokasi belum lengkap tercatat belum diputuskan dalam PRD; tes tidak boleh menegaskan kebijakan tersebut tanpa keputusan produk.

#### WEB-PET-06 — detail kebun, tab, dan data ringkasan

1. Buka detail Kebun A dari kartu dan pastikan nama serta konteks wilayah benar.
2. Periksa tab Ikhtisar, Info, Pohon, Catatan, Panen, dan Relasi yang tersedia untuk role petani.
3. Pastikan kartu ringkasan hanya memakai data kebun tersebut; nilai kosong diberi label “Belum tersedia” sesuai UI.
4. Pindah tab, reload halaman, dan gunakan Back/Forward; pastikan kebun dan tab tetap sesuai URL/state yang didukung.
5. Ubah filter aktivitas dan rentang tanggal panen; verifikasi hasil hanya dari kebun itu dan rentang yang dipilih.

#### WEB-PET-07 — ubah dan hapus kebun dengan dependency guard

1. Ubah nama/keterangan atau field kebun yang dapat diedit pada Kebun A; simpan dan verifikasi perubahan.
2. Coba batalkan modal edit; pastikan tidak ada perubahan.
3. Minta hapus Kebun A yang mempunyai pohon; pastikan guard dependency menolak sesuai aturan bisnis dan histori tetap ada.
4. Minta hapus kebun fixture kosong; batalkan pada dialog pertama dan pastikan record tidak berubah.
5. Ulangi, konfirmasi hapus, pastikan record masuk Trash/soft delete dan tidak lagi tampil di daftar aktif.

#### WEB-PET-08 — buat pohon dari dashboard/detail kebun

1. Dari Kebun A pilih Tambah Pohon.
2. Pilih varietas aktif dan isi field yang diwajibkan UI saat ini; jangan mengasumsikan kode manual jika form membangkitkannya.
3. Simpan; pastikan pohon terhubung ke kebun, varietas benar, dan identitas/kode yang dihasilkan stabil setelah reload.
4. Coba tanpa varietas atau field wajib; verifikasi pesan validasi dan tidak ada pohon baru.
5. Pastikan pohon baru muncul pada tab Pohon dan dashboard pohon.

#### WEB-PET-09 — relasi pemilik/petani kebun (admin)

1. Sebagai admin, pada detail kebun buka tab Relasi.
2. Hubungkan profil pemilik fixture dengan tanggal/persentase bila field tersebut ditampilkan; simpan dan verifikasi relasi aktif.
3. Coba total persentase kepemilikan di atas 100% bila UI mendukung persentase; pastikan ditolak oleh validasi/API.
4. Tugaskan akun petani fixture ke kebun; verifikasi petani tersebut dapat melihat kebun setelah login dan petani lain tidak.
5. Lepas/akhiri relasi uji yang dibuat; pastikan audit/riwayat dan scope akses mengikuti kontrak.

#### WEB-PET-10 — cuaca dan cetak QR lembar kebun

1. Buka panel cuaca untuk kebun dengan koordinat fixture; verifikasi data atau empty/error state yang eksplisit.
2. Simulasikan cuaca gagal; pastikan UI memberi retry tanpa mengubah data kebun.
3. Dari dashboard Kebun pilih cetak label QR; pastikan hanya pohon pada kebun itu masuk pratinjau.
4. Pilih semua lalu batal; pastikan tidak ada unduhan/print.
5. Jalankan cetak dengan pohon terpilih; verifikasi jumlah label sama dengan pilihan dan URL QR mengarah ke pohon yang benar.

### WEB-PET-TREE — daftar pohon dan detail

#### WEB-PET-11 — daftar, cari, filter, dan pagination pohon

1. Buka Pohon; cari berdasarkan nama dan kode pohon.
2. Filter satu per satu menurut kebun, varietas, dan status; verifikasi setiap hasil cocok dengan fixture.
3. Gabungkan filter; reset dan pastikan seluruh scope kembali.
4. Uji halaman berikut/sebelumnya bila jumlah hasil memicu pagination.
5. Sebagai Petani, coba membuka URL detail pohon milik `PETANI_B`; pastikan tidak ada data pribadi atau histori yang tampil.

#### WEB-PET-12 — detail pohon, identitas, tab, dan histori

1. Buka detail pohon fixture dari daftar dan breadcrumb.
2. Verifikasi kebun asal, varietas, status, tanggal tanam/umur dan field yang belum ada.
3. Buka tab Pengukuran, Timeline, dan Foto; pastikan isi setiap tab cocok dengan fixture.
4. Klik setiap tautan aktivitas/panen di timeline; pastikan target record dan pohonnya benar.
5. Buka modal QR; pastikan token/tautan mengarah ke halaman publik untuk pohon itu.

#### WEB-PET-13 — pengukuran historis

1. Pada detail pohon pilih Tambah Pengukuran.
2. Isi tanggal dan satu atau lebih ukuran yang diterima form (tinggi, diameter, lebar tajuk), serta catatan opsional.
3. Simpan; verifikasi pengukuran baru muncul sebagai entri histori dengan nilai/tanggal yang sama.
4. Tambahkan pengukuran kedua dengan tanggal berbeda; pastikan pengukuran pertama tidak tertimpa.
5. Coba kirim tanpa tanggal/ukuran atau nilai negatif; verifikasi ditolak dan tidak ada histori baru.
6. Ulangi dari route Pengukuran Pohon; filter kebun dan pilihan pohon harus menampilkan histori yang sama.

#### WEB-PET-14 — edit pohon dan penghapusan aman

1. Edit nama/status/tanggal tanam/catatan field yang tersedia; simpan dan verifikasi pada daftar serta detail.
2. Ubah varietas/kebun hanya bila kontrol mengizinkan; cek kode tampilan terbarui sesuai aturan tanpa mengubah ID relasi.
3. Batalkan edit dan pastikan tidak ada perubahan.
4. Coba soft delete pohon yang mempunyai histori pengukuran/aktivitas/panen; pastikan server menolak dan mengarahkan ke perubahan status bila demikian rancangan.
5. Soft delete pohon fixture tanpa histori; konfirmasi, lalu verifikasi tidak tampil pada daftar aktif dan tercatat pada Trash.

#### WEB-PET-15 — foto pohon

1. Buka tab Foto; unggah file gambar valid dengan caption.
2. Verifikasi status upload selesai, thumbnail tampil, dan caption tersimpan setelah reload.
3. Unggah tipe file tidak didukung dan file melewati batas ukuran yang ditetapkan aplikasi; pastikan ditolak dengan pesan tanpa record foto setengah jadi.
4. Simulasikan jaringan putus saat upload; verifikasi status gagal dan mekanisme retry tidak menggandakan foto.
5. Hapus foto fixture; konfirmasi dan verifikasi tidak lagi tampil, tanpa menghapus pohon.

### WEB-PET-ACTIVITY — aktivitas/perawatan

#### WEB-PET-16 — filter dan navigasi aktivitas

1. Buka Aktivitas/Perawatan; pastikan pilihan jenis yang benar-benar ditampilkan (termasuk penyiraman, pemupukan, pruning/pemangkasan, penyemprotan, pembungaan, perkembangan buah).
2. Filter menurut kebun, target per kebun/per pohon, jenis, tanggal mulai/akhir, dan teks pencarian.
3. Verifikasi hasil sesuai gabungan filter; reset dan pastikan daftar kembali.
4. Buka item dari riwayat/dashboard dan pastikan tanggal, target, dan jenis konsisten.

#### WEB-PET-17 — buat penyiraman dan pemangkasan

1. Buka form aktivitas dan pilih Penyiraman; pilih target kebun atau pohon.
2. Isi tanggal, metode (Manual/Irigasi tetes/Sprinkler/Lainnya), volume liter valid, dan catatan.
3. Simpan; verifikasi aktivitas muncul di riwayat kebun serta pohon bila target pohon.
4. Ulangi untuk Pemangkasan dengan kategori sanitasi/bentuk/produksi/lainnya.
5. Coba volume nol/negatif, tanggal kosong, target tanpa kebun, dan pohon dari kebun lain; pastikan ditolak.

#### WEB-PET-18 — buat pemupukan/penyemprotan dengan beberapa produk

1. Pilih jenis Pemupukan; pilih target, tanggal, metode, lalu produk aktif.
2. Isi jumlah dan satuan; tambahkan baris produk kedua, lalu hapus baris yang tidak diperlukan.
3. Simpan; verifikasi seluruh produk/dosis tersimpan pada satu aktivitas dan tampil di detail/riwayat.
4. Ulangi untuk Penyemprotan dengan metode yang tersedia.
5. Kirim tanpa produk/dosis/metode wajib dan dengan jumlah invalid; pastikan validasi field dan tidak ada record parsial.
6. Pilih produk nonaktif bila muncul di master; aplikasi harus mengikuti kebijakan UI/API dan tidak menerima produk yang dilarang.

#### WEB-PET-19 — pembungaan dan perkembangan buah

1. Buat catatan pembungaan dengan target, tanggal, status tahap, jumlah bunga, dan catatan.
2. Verifikasi tahapan Mulai Berbunga/Berbunga Penuh/Selesai Berbunga tampil benar.
3. Buat catatan perkembangan buah dengan tahap Pentil/Pembesaran/Pematangan/Siap Panen/Lainnya dan jumlah bila diisi.
4. Pastikan catatan muncul pada riwayat kebun dan timeline pohon yang tepat.
5. Uji angka negatif, tanggal kosong, dan target tidak cocok; pastikan tidak tersimpan.

### WEB-PET-HARVEST — musim, sesi, hasil, laporan, penjualan

#### WEB-PET-20 — musim panen

1. Buka tab Musim Panen; cari berdasarkan nama dan filter berdasarkan kebun.
2. Buat musim baru dengan kebun, nama unik, tanggal mulai/akhir, dan status `planned`.
3. Pastikan musim tampil pada daftar dan pilihan sesi untuk kebun yang sama.
4. Uji nama kosong, tanggal akhir sebelum tanggal mulai, dan kebun di luar scope; pastikan ditolak.
5. Pastikan musim milik Kebun A tidak muncul sebagai pilihan untuk Kebun B.

#### WEB-PET-21 — sesi panen

1. Buka tab Sesi Panen; pilih kebun dan musim terkait bila form mewajibkannya.
2. Buat sesi bertanggal fixture dengan nama dan catatan unik.
3. Pastikan sesi muncul satu kali, terkait kebun/musim yang benar, dan dapat dipilih untuk catatan hasil.
4. Uji kebun tanpa musim bila pilihan opsional, sesi di luar scope, tanggal kosong, dan pengiriman berulang.
5. Uji filter kebun, musim, tanggal mulai/akhir; verifikasi daftar sesi dan hasil mengikuti filter.

#### WEB-PET-22 — hasil panen per pohon dan grade

1. Buka Catat Hasil Panen; pilih sesi dan pohon yang berada di kebun sesi.
2. Isi jumlah buah, berat total, dan catatan; simpan.
3. Pastikan hasil tampil pada daftar hasil sesi, detail kebun, detail pohon, dan laporan dengan jumlah/berat sama.
4. Ulangi dengan opsi rincian grade; isi grade, buah, dan berat untuk beberapa baris.
5. Pastikan penjumlahan grade konsisten dengan total dan tes duplikasi pohon/sesi ditolak.
6. Uji nilai negatif/nol yang tidak valid, pohon beda kebun, sesi tertutup/tidak aktif jika kebijakan berlaku; pastikan API menolak.

#### WEB-PET-23 — laporan, grouping, dan ekspor

1. Buka tab Laporan; pilih filter kebun, musim/sesi, tanggal, dan grouping yang tersedia.
2. Bandingkan total buah, berat, rincian grade, dan produktivitas dengan agregat fixture.
3. Ubah grouping; pastikan baris/label ringkasan berubah sesuai dimensi yang dipilih.
4. Ekspor CSV; pastikan file terunduh, header dan baris mengikuti filter, dan tidak memuat data di luar scope.
5. Buat nilai fixture yang diawali `=`, `+`, `-`, atau `@`; pastikan ekspor disanitasi agar tidak menjadi formula spreadsheet aktif.

#### WEB-PET-24 — penjualan panen

1. Pada detail kebun buka subtab Penjualan dan catat penjualan.
2. Isi tanggal, pembeli opsional, referensi/catatan, hasil panen pohon, grade bila ada, satuan, kuantitas terjual, dan harga satuan.
3. Simpan; verifikasi transaksi muncul sekali dan total nilai = kuantitas × harga sesuai aturan API.
4. Uji field wajib kosong, kuantitas/harga negatif, kuantitas melebihi jumlah yang tersedia bila aturan membatasi, dan record panen dari kebun lain.
5. Void transaksi uji; verifikasi status batal dan ringkasan revenue tidak lagi menghitungnya, dengan histori tetap ada.

### WEB-ADMIN — wilayah, master, pengguna, sistem

#### WEB-ADM-01 — katalog wilayah dan desa operasional

1. Login `ADMIN`, buka Wilayah, pilih mode Katalog Referensi.
2. Pilih tingkat Provinsi, Kabupaten/Kota, Kecamatan, dan Desa; cari berdasarkan nama dan kode referensi.
3. Verifikasi parent path dan tingkat wilayah sesuai data referensi; ubah kata kunci dan reset.
4. Pindah ke mode Desa Operasional; cari desa yang dipakai dan verifikasi ringkasan jumlah blok/kebun/pohon.
5. Buka detail desa, kembali melalui breadcrumb, dan coba edit data fixture bila aksi diizinkan.
6. Soft delete hanya desa fixture kosong; pastikan desa dengan dependensi aktif ditolak sesuai guard.

#### WEB-ADM-02 — blok dan approval

1. Buka Blok; filter menurut desa/status dan cari nama.
2. Buat blok dengan desa induk, nama, luas opsional, dan deskripsi.
3. Pastikan blok tampil di desa induk dan daftar; buka detail blok.
4. Edit nama/luas/deskripsi lalu batalkan; pastikan tidak berubah. Edit ulang lalu simpan dan verifikasi.
5. Jalankan aksi persetujuan/penolakan pada record approval fixture; pastikan status berubah sekali dan komentar/pesan tampil jika diwajibkan.
6. Uji penghapusan blok dengan kebun aktif, permintaan hapus, batal dialog, dan konfirmasi pada fixture kosong.
7. Jangan menganggap aturan penolakan blok sebagai lulus/gagal sebelum konflik spesifikasi soft-delete vs hard-delete diselesaikan.

#### WEB-ADM-03 — kebun, pencarian, edit, dependency guard

1. Buka daftar Kebun sebagai admin; cari dan filter lokasi; verifikasi tabel/kartu dan pagination.
2. Buka kebun fixture dan verifikasi detail, relasi pohon/pemilik/petani.
3. Edit desa/blok/nama/nomor/luas/alamat/deskripsi sesuai field UI; pastikan blok yang dipilih milik desa tersebut.
4. Simpan dan verifikasi tabel, detail, serta konteks pohon terkait konsisten.
5. Coba hapus kebun yang memiliki pohon; verifikasi dependency guard, bukan cascade delete.
6. Hapus kebun kosong fixture melalui konfirmasi; pastikan masuk Trash dan dapat dipulihkan.

#### WEB-ADM-04 — profil petani/pemilik

1. Buka menu Petani; cari nama/kontak dan filter kategori perorangan, kelompok/koperasi, organisasi/perusahaan.
2. Tambahkan profil dengan nama, kategori, telepon/email/alamat sesuai field yang tersedia.
3. Verifikasi profil tampil dan bisa dihubungkan ke kebun.
4. Edit tiap field yang relevan; simpan lalu verifikasi hasil.
5. Uji email/kontak malformed bila divalidasi, nama kosong, pembatalan modal, dan duplikasi sesuai aturan API.
6. Hapus profil fixture yang tidak terkait; verifikasi soft delete. Untuk profil terkait, cek dependency behavior dan jangan menghapus relasi lain diam-diam.

#### WEB-ADM-05 — pohon dan varietas

1. Buka daftar Pohon sebagai admin; uji cari, filter kebun/varietas/status, pagination, dan detail.
2. Tambahkan pohon dengan kebun, varietas, nama/tanggal/status sesuai form; verifikasi identitas dan relasi.
3. Edit varietas/status/tanggal/catatan yang tersedia; pastikan status dikenali dan kode tampilan mengikuti aturan.
4. Buka Varietas; cari nama/kode, buka detail, tambahkan varietas fixture, lalu edit asal/karakteristik/deskripsi.
5. Gunakan varietas pada form tambah pohon; verifikasi opsi muncul hanya bila aktif/diizinkan.
6. Pastikan halaman tidak menampilkan aksi hapus varietas jika UI tidak menyediakannya.

#### WEB-ADM-06 — kategori dan produk pertanian

1. Buka Produk Pertanian dan tab Kategori.
2. Buat kategori aktif fixture; cari, edit nama/deskripsi, dan verifikasi perubahan.
3. Buat produk dengan nama, kategori, satuan, merek/bahan aktif/deskripsi opsional, serta status aktif.
4. Verifikasi produk muncul dalam tab Produk dan dapat dipilih pada form pemupukan/penyemprotan.
5. Nonaktifkan produk; pastikan indikator/status berubah dan produk tidak tersedia untuk aktivitas baru bila aturan aplikasi demikian.
6. Uji kategori wajib kosong, produk tanpa nama/kategori, duplicate sesuai API, pembatalan modal, hapus produk fixture dan dependency guard untuk kategori yang masih dipakai.

#### WEB-ADM-07 — Pusat QR dan batch operation

1. Buka Pusat QR; cari kode/nama pohon, filter desa/blok/kebun/status QR, dan reset semua filter.
2. Verifikasi ringkasan jumlah/status cocok dengan record dalam scope.
3. Pilih satu pohon tanpa QR; jalankan Buat/Lihat QR dan verifikasi token unik serta status aktif.
4. Buka QR dan verifikasi URL publik mengarah ke pohon yang sama.
5. Pilih beberapa pohon dan jalankan setiap mode operasi massal yang tersedia: generate/ensure, aktifkan/nonaktifkan, atau regenerasi.
6. Pastikan laporan batch menyebut sukses/gagal per item dan item gagal tidak dilaporkan sukses.
7. Cetak/unduh lembar QR untuk pilihan; hitung label dan cocokkan pohon.
8. Uji tanpa pilihan, select all halaman, pergantian halaman, dan reset pilihan.

#### WEB-ADM-08 — Pengguna, role, organisasi

1. Buka Pengguna & Akses; cari nama/email, filter role/status, dan pagination.
2. Buat pengguna dengan nama, email unik, kata sandi, dan role petani; verifikasi tampil sekali.
3. Coba pilih atau kirim role selain role yang tersedia (`petani`, `super_admin`) melalui UI; UI/API harus menolak role tidak sah.
4. Edit role pengguna fixture; verifikasi role baru dan permission/menu setelah sesi dimuat ulang.
5. Aktifkan/nonaktifkan pengguna; verifikasi status dan token pengguna nonaktif ditolak saat login/request berikutnya.
6. Uji perlindungan akun admin aktif, larangan menonaktifkan diri sendiri bila kebijakan berlaku, email duplikat, dan kata sandi invalid.
7. Bila tab organisasi tersedia: buat organisasi dengan nama/kode/alamat, verifikasi daftar, lalu edit jika tindakan tersedia.

#### WEB-ADM-09 — role dan permission

1. Buka route `/admin/roles` dan tab Role & Permission.
2. Periksa role yang tersedia dan daftar permission tanpa membuat role lain.
3. Buka detail/expand role; verifikasi label izin cocok dengan role fixture.
4. Bila perubahan permission diaktifkan pada UI, ubah permission pada role uji yang aman; simpan, login ulang sebagai user terkait, dan cek menu serta akses API.
5. Jika UI hanya baca, pastikan tidak ada kontrol edit yang dapat mengirim perubahan.

#### WEB-ADM-10 — Audit Log

1. Catat timestamp awal fixture, lalu lakukan satu edit nama record dan satu soft delete fixture.
2. Buka Audit Log dan cari/filter aksi yang dibuat.
3. Buka detail audit; verifikasi aktor, jenis objek, action, waktu, dan perubahan yang aman tanpa secret/token.
4. Pastikan Petani tidak dapat membuka log global; Admin dengan permission audit dapat membaca.

#### WEB-ADM-11 — Log Sinkronisasi dan monitoring web

1. Buka Log Sinkronisasi; uji filter status dan keadaan kosong.
2. Jika fixture log tersedia, buka detail/list dan cocokkan status/error per item dengan data fixture.
3. Buka Monitoring, pindah tab Cuaca dan IoT; uji pemilihan kebun/lokasi dan rentang yang tersedia.
4. Verifikasi loading, data, empty state, serta error API; jangan menganggap simulasi device/telemetri sebagai fungsi mobile yang diuji.

#### WEB-ADM-12 — Trash: pulihkan dan purge terisolasi

1. Buat lalu soft delete satu record fixture yang aman; buka Pusat Data Terhapus.
2. Filter menurut jenis objek; verifikasi hanya item soft-deleted yang cocok.
3. Pilih Batal pada dialog pemulihan; pastikan item tetap berada di Trash.
4. Pulihkan item; verifikasi kembali aktif, relasi/aksesnya benar, dan audit mencatat pemulihan.
5. Untuk uji purge, gunakan **hanya** record khusus yang dibuat pada database disposable dan telah dipastikan tidak memiliki dependensi; konfirmasi purge lalu pastikan record hilang permanen.
6. Jangan pernah menjalankan purge terhadap database dev bersama atau produksi.

### WEB-CROSS — UI umum, error, dan aksesibilitas

#### WEB-CROSS-01 — menu dan direct route

1. Setelah login sebagai tiap role, kumpulkan seluruh link menu yang tampak dan kunjungi satu per satu.
2. Cocokkan tujuan link dengan judul/route; tandai route alias/legacy yang memang diarahkan ke route baru.
3. Buka setiap route detail dengan ID fixture valid, ID tidak ada, dan ID milik pengguna lain.
4. Pastikan halaman valid, not-found/error, atau forbidden ditampilkan tanpa crash atau bocor data.

#### WEB-CROSS-02 — loading, kosong, error, retry, dan submit ganda

Untuk setiap halaman daftar dan form utama:

1. Tahan respons API; pastikan skeleton/loading terlihat dan tidak ada aksi submit ganda.
2. Kembalikan daftar kosong; pastikan empty state jelas dan tombol tambah tampil hanya jika role berhak.
3. Kembalikan 422; pastikan pesan field terkait dan nilai input tetap tersimpan.
4. Kembalikan 401/403; pastikan sesi/izin ditangani dan data terlindungi tidak tetap terlihat.
5. Kembalikan 500/timeout; tekan Coba lagi; pastikan tidak tercipta duplikat setelah server pulih.

#### WEB-CROSS-03 — aksesibilitas inti

1. Jalankan axe pada beranda, login, register, dashboard petani/admin, tiap halaman modul, modal create/edit, dan dialog konfirmasi.
2. Jalankan keyboard-only: Tab/Shift+Tab, Enter/Space, Escape pada modal, fokus awal dan fokus kembali setelah tutup.
3. Pastikan setiap input memiliki label, error diumumkan, tombol memiliki nama yang cocok dengan teks terlihat, dan tabel memiliki heading.
4. Pelanggaran axe harus diperbaiki; pengecualian hanya boleh berupa aturan spesifik dengan alasan dan selector terbatas.

#### WEB-CROSS-04 — tampilan web pada viewport

1. Jalankan alur login, cari record, buka modal, simpan, dan konfirmasi pada desktop dan viewport sempit.
2. Pastikan tabel dapat diakses/di-scroll, tombol aksi tidak tertutup, dialog dapat digulir, dan sidebar tidak menutupi konten.
3. Ini adalah uji responsivitas website di browser, bukan pengujian aplikasi mobile atau emulator.

### Kriteria untuk menyatakan cakupan lengkap

Skenario dianggap siap diotomatisasi setelah setiap aksi interaktif yang tampak pada halaman aktif dipetakan ke salah satu ID di atas atau ditambahkan sebagai ID baru. Sebelum menyebut seluruh fungsi web sudah tercakup, buat checklist inventaris dari source untuk seluruh tombol/form/filter/tab/link dan catat status masing-masing: `covered`, `not applicable`, `blocked by API/fixture`, atau `requires product decision`. Jangan melaporkan `blocked` atau `not applicable` sebagai lulus.
