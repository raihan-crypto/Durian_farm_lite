# PRD Fitur — Kebun dan Wilayah

- **ID**: `FEAT-GARDEN-TERRITORY-01`
- **Status**: `DRAFT` (usulan; belum menjadi kontrak implementasi)
- **Versi**: 1.0
- **Tanggal**: 2026-11-25
- **Modul**: Registrasi Owner, Kebun, Wilayah, Pohon, Otorisasi
- **Repository terdampak saat implementasi**: specification, API, web; mobile bila daftar kebun/sync lokal ikut diubah
- **PRD dasar**: [`durian-farm-api/docs/PRD.md`](../../../durian-farm-api/docs/PRD.md)
- **Design spec**: [`DESIGN_SPEC.md`](../design/DESIGN_SPEC.md)
- **Aturan terverifikasi**: [`BUSINESS_RULES.md`](BUSINESS_RULES.md), [`RBAC_AND_SECURITY_MATRIX.md`](../security/RBAC_AND_SECURITY_MATRIX.md), [`API_CONTRACTS_V1.md`](../api/API_CONTRACTS_V1.md)

> Dokumen ini adalah PRD fitur tambahan untuk kebutuhan Kebun dan Wilayah. Dokumen ini tidak mengubah PRD dasar sampai ditinjau dan disetujui. Status `DRAFT` juga berarti dampak pada role, kontrak API, dan onboarding perlu dianalisis sebelum implementasi.

## 1. Latar Belakang

Owner baru perlu menyelesaikan pembuatan akun dengan singkat. Pemilihan desa dan blok dipindahkan dari formulir registrasi awal ke dashboard setelah akun berhasil dibuat. Setelah lokasi kebun lengkap, pengguna membutuhkan daftar **Kebun** yang dapat dicari, dibuka untuk melihat rincian, dan dikelola sesuai izin.

Kartu daftar kebun memperlihatkan nama kebun dan Desa · Blok; detail kebun menyediakan informasi pemilik, luas, serta ringkasan pohon. Data harus tetap terisolasi: Petani hanya melihat kebun yang termasuk scope akunnya. Otorisasi tetap diberlakukan di backend.

Untuk versi produk yang difokuskan pada Super Admin dan Petani, pembuatan kebun Petani harus dimulai dari informasi minimum. Detail operasional dapat dilengkapi setelah kebun tercatat agar form awal tidak membebani pengguna.

## 2. Tujuan dan Bukan Tujuan

### Tujuan

- Menyingkat pendaftaran akun dengan memindahkan pemilihan desa/blok ke dashboard.
- Membantu owner melihat seluruh kebun yang menjadi miliknya dan menelusuri detailnya.
- Menyediakan pencarian kebun yang mudah digunakan pada ponsel dan desktop.
- Menyediakan tindakan lihat, tambah, ubah, dan hapus kebun sesuai izin serta aturan ketergantungan data.
- Menampilkan ringkasan pohon yang mudah dipahami tanpa memadatkan seluruh detail ke dalam satu baris.
- Menjaga isolasi data menurut hubungan kepemilikan, penugasan, role, dan cakupan wilayah yang berlaku.
- Memisahkan akses administrasi Super Admin dari pengalaman kerja Petani yang ringkas.
- Membuat kebun baru dengan data minimum lalu melengkapi informasi opsional pada langkah berikutnya.

### Bukan Tujuan

- Mengubah aturan bisnis hierarki desa → blok → kebun → pohon.
- Mengubah role atau memberi izin akses lintas pemilik.
- Menghapus batas otorisasi backend dengan mengandalkan filter UI.
- Mengubah aturan historis pohon, pengukuran, aktivitas, atau panen.
- Menetapkan bukti legal kepemilikan atau alur persetujuan baru yang belum disepakati.
- Menghapus kebun secara permanen atau menghapus pohon/riwayat secara massal.

## 3. Pengguna dan Cakupan Akses

| Aktor | Daftar yang dapat dilihat | Tindakan yang ditampilkan |
|---|---|---|
| `petani` | Kebun dalam cakupan akun melalui relasi kepemilikan aktif dan/atau hubungan bisnis yang disetujui | Mengelola kebun miliknya; tidak mengakses master Desa, Blok, Petani, atau Varietas |
| `super_admin` | Cakupan lintas organisasi sesuai kebijakan sistem | Administrasi dan pengelolaan sesuai permission; seluruh operasi tetap diaudit |

Role aplikasi pada versi ini hanya `petani` dan `super_admin`. Pemilik kebun adalah profil/relasi bisnis, bukan role tersendiri. Cakupan Super Admin dan Petani di server harus tetap diperiksa pada setiap operasi. Dokumen ini menyatakan target produk; perilaku runtime aktual masih perlu diselaraskan melalui perubahan implementasi dan verifikasi terpisah.

## 4. Alur Produk

### 4.1 Registrasi akun owner

`Pilih peran Petani → isi data akun wajib → buat akun → masuk ke dashboard`.

Form registrasi akun tidak meminta desa atau blok. Registrasi akun berhasil secara terpisah dari pembuatan kebun. Sesudah masuk, dashboard menunjukkan keadaan awal **Belum ada kebun terdaftar** dan satu tindakan utama **Daftarkan kebun**. Jangan menyatakan kebun telah terdaftar sebelum data kebun berhasil disimpan.

### 4.2 Daftarkan kebun melalui dashboard

`Dashboard → Daftarkan kebun → isi nama kebun → pilih desa → pilih blok → masukkan nomor kebun bila diperlukan → simpan → konfirmasi berhasil → Lihat kebun → lengkapi data opsional`.

Form dimulai dari nama kebun, lalu Petani memilih Desa dan Blok. Pilihan Blok hanya menampilkan nama blok, tanpa kode blok. Tahap awal meminta nama, wilayah, dan nomor kebun bila hendak ditentukan manual. Nomor kebun tetap dapat dibuat otomatis mulai dari nomor tersedia 100 jika input dikosongkan, tetapi jangan tampilkan helper text “Kosongkan untuk nomor otomatis mulai dari 100 (unik dalam blok)”. Nomor ditampilkan sebagai tiga digit (`27` menjadi `027`). Nomor harus unik di dalam blok; benturan nomor ditolak dengan pesan yang membantu.

Setelah kebun berhasil dibuat, tampilkan pesan sukses dengan satu tindakan utama **Lihat kebun**. Detail kebun menyediakan tindakan **Lengkapi data kebun** untuk memasukkan luas dan patokan/deskripsi lokasi. Longitude dan latitude tidak diminta atau ditampilkan pada alur Petani versi ini. Perubahan ini merupakan target produk; backend/schema aktual perlu diselaraskan sebelum dinyatakan tersedia.

### 4.3 Cari dan lihat daftar/detail

`Kebun → cari/filter → pilih kartu → Dashboard Kebun`.

Dashboard Petani dan halaman Kebun menampilkan daftar kebun dalam kartu dengan komponen yang sama. Kartu mempertahankan informasi kebun yang saat ini relevan, kecuali nomor kebun, luas, dan populasi pohon; seluruh kartu menjadi satu tombol penuh untuk membuka kebun tanpa tombol terpisah. Memilih kartu membuka **Dashboard Kebun**, bukan langsung mencampurkan data berbagai kebun. Dashboard Kebun memuat ringkasan sesuai kebun aktif, **Ringkasan & Cuaca**, **Info Kebun**, **Pohon**, **Catatan Kebun**, dan **Panen**. Detail kebun menampilkan informasi lengkap serta ringkasan pohon menurut umur, status, dan varietas. Informasi yang tidak tersedia atau belum tercatat ditampilkan sebagai **Belum tersedia**, bukan ditebak.

Semua pohon, pengukuran, QR, catatan, dan panen pada layar ini menggunakan kebun aktif sebagai konteks. Detail Pohon memuat identitas pohon, **Pengukuran & riwayat**, dan QR sesuai izin. Aktivitas/Perawatan Petani menyediakan **Penyiraman**, **Pemupukan**, dan **Pruning** dengan sasaran per pohon/per kebun dan filter yang terkelompok. **Penyemprotan**, **Pembungaan**, dan **Perkembangan buah** yang telah ada tetap tersedia. Panen memuat **Sesi & catatan panen** dan **Laporan**.

Cuaca hanya ditampilkan di Dashboard Kebun berdasarkan kebun yang sedang dibuka; Dashboard Petani global tidak menampilkan cuaca campuran. Kegagalan cuaca tidak boleh menyembunyikan informasi kebun atau menghalangi fitur lainnya.

### 4.4 Ubah dan hapus kebun

- Letakkan tindakan **Edit kebun** dan **Hapus kebun** di halaman detail kebun. Keduanya jarang digunakan dan tidak boleh menjadi aksi cepat pada kartu agar mengurangi risiko salah tekan.
- Ubah hanya data yang tersedia untuk diedit dan diizinkan. Simpan perubahan dengan umpan balik jelas; kegagalan mempertahankan isian.
- Hapus menggunakan soft delete sesuai pola data saat ini. Jelaskan akibatnya dan minta konfirmasi sebelum menghapus.
- Sistem saat ini menolak penghapusan kebun yang masih memiliki pohon terdaftar. UI menjelaskan alasan dan memberi tautan ke daftar pohon bila tersedia; jangan menghapus pohon secara otomatis atau menawarkan bypass.
- Jika pengguna bukan pemilik/role/permission yang berwenang, tindakan tulis tidak ditampilkan dan server tetap menolak akses langsung.
- Data pohon dapat dikelola dari daftar pohon pada detail kebun sesuai permission. Sistem saat ini menolak penghapusan pohon yang memiliki riwayat pengukuran, aktivitas, atau panen; UI mengarahkan pengguna untuk mengubah status pohon.

## 5. Kebutuhan Fungsional

| ID | Kebutuhan |
|---|---|
| `FR-GW-01` | Form registrasi owner tidak meminta input desa atau blok. Akun owner dibuat tanpa mencatat kebun sampai lokasi kebun dilengkapi melalui dashboard. |
| `FR-GW-02` | Dashboard menampilkan keadaan kosong dan CTA **Daftarkan kebun** jika owner belum memiliki kebun yang dapat diakses. |
| `FR-GW-03` | Tahap awal pembuatan kebun meminta nama terlebih dahulu, lalu Desa, Blok, dan nomor kebun opsional; luas, patokan, dan data tambahan dilengkapi setelah kebun tersimpan. |
| `FR-GW-04` | Nomor kebun dapat dimasukkan Petani atau otomatis dibuat dengan mencari nomor tersedia mulai 100 bila kosong; tampilkan dengan tiga digit dan pastikan unik pada blok yang dipilih. |
| `FR-GW-05` | Pembuatan kebun tidak meminta longitude atau latitude pada versi ini. |
| `FR-GW-06` | Kartu daftar menampilkan nama kebun dan Desa · Blok; detail kebun memuat nomor/kode, luas dalam meter persegi, desa, blok, owner aktif, dan ringkasan data pohon. |
| `FR-GW-07` | Ringkasan pohon mencakup umur, jumlah total, jumlah aktif/nonaktif, dan varietas. Rincian tersedia pada detail/daftar pohon. |
| `FR-GW-08` | Umur pohon dihitung dari tanggal tanam atau umur tanam yang tercatat; jika tidak tersedia, UI menyatakan belum tersedia. |
| `FR-GW-09` | Status pohon rinci tidak disamarkan pada detail. |
| `FR-GW-10` | Varietas ditampilkan pada detail pohon; Petani tidak mendapat halaman master pengelolaan Varietas. |
| `FR-GW-11` | Owner bersama hanya dapat melihat kebun yang memiliki relasi kepemilikan aktif dan sesuai scope akun. |
| `FR-GW-12` | Pencarian kebun mendukung nama dan hasil yang dapat dipahami; pencarian tidak memperluas scope akses. |
| `FR-GW-13` | Daftar kebun mendukung pagination/daftar bertahap. Pencarian/filter mengembalikan pengguna ke halaman hasil pertama. |
| `FR-GW-14` | Setelah pembuatan berhasil, layar sukses menyediakan tindakan **Lihat kebun**; data tambahan dilengkapi dari detail kebun. |
| `FR-GW-15` | Luas disimpan/ditampilkan dengan satuan kanonik m²; migrasi nilai lama hektare menggunakan konversi 1 ha = 10.000 m². |
| `FR-GW-16` | Penghapusan, perubahan, dan tindakan pohon tetap mengikuti permission serta dependency guard; kegagalan menjelaskan langkah lanjut tanpa membocorkan data. |
| `FR-GW-17` | Memilih kebun membuka Dashboard Kebun yang menampilkan Ringkasan & Cuaca, Info Kebun, Pohon, Catatan Kebun, dan Panen dalam konteks kebun aktif. |
| `FR-GW-18` | Cuaca tampil di Dashboard Kebun untuk kebun yang dipilih dan tidak tampil sebagai panel global pada Dashboard Petani. |
| `FR-GW-19` | Detail Pohon menyediakan Pengukuran & riwayat serta QR sesuai izin; kebun asal pohon terlihat jelas. |
| `FR-GW-20` | Aktivitas/Perawatan Petani menyediakan Penyiraman, Pemupukan, dan Pruning dengan field sesuai jenis serta sasaran satu pohon atau satu kebun; jenis Penyemprotan, Pembungaan, dan Perkembangan buah yang sudah tersedia tetap dipertahankan. |
| `FR-GW-21` | Panen dalam Dashboard Kebun menyediakan Sesi & catatan panen dan Laporan untuk kebun aktif. |
| `FR-GW-22` | `sync.access` adalah permission target bagi Petani untuk sinkronisasi dalam scope akun/kebun; UI tidak mengklaim aktif sebelum backend memberikan izin dan kontrak sync tersedia. |
| `FR-GW-23` | Form tambah kebun meminta nama terlebih dahulu, lalu Desa dan Blok; opsi Blok menampilkan nama blok tanpa kode. |
| `FR-GW-24` | Helper text nomor otomatis yang ditentukan produk tidak ditampilkan; perilaku nomor otomatis mulai dari 100 tetap berjalan bila nomor tidak dimasukkan. |
| `FR-GW-25` | Kartu kebun pada Dashboard Petani dan halaman Kebun menggunakan komponen yang sama dan mempertahankan informasi yang ada kecuali nomor kebun, luas, dan populasi pohon; seluruh kartu menjadi target buka kebun. |
| `FR-GW-26` | Aksi Edit dan Hapus kebun berada pada detail kebun, bukan kartu daftar; penghapusan tetap tunduk pada izin, konfirmasi, dan dependency guard. |

## 6. Kebutuhan Data untuk Tampilan

Daftar kolom yang diminta dan sumber data yang sudah diketahui:

| Informasi | Sumber/aturan |
|---|---|
| Luas kebun | Satuan kanonik produk m² untuk input, storage, API, dan tampilan. Migrasi nilai lama `area_hectares` mengonversi hektare × 10.000 ke m². |
| Nama kebun | `gardens.name` |
| Blok dan desa | Relasi kebun ke `blocks` lalu `villages` |
| Pemilik | Relasi `garden_owners` dengan owner dan tanggal aktif |
| Jumlah pohon | Hitungan pohon pada kebun |
| Umur pohon | `planted_at` atau `planting_age_months`; hitung per pohon dan rangkum hanya dengan label rentang yang jelas |
| Pohon aktif/nonaktif | Jumlah menurut `trees.status`; tampilkan rincian status pada detail |
| Varietas | Relasi `trees.variety_id` ke katalog varietas; daftar varietas yang terkait pada pohon kebun |

Kartu kebun di Dashboard Petani, Dashboard Kebun/daftar Kebun memakai satu pola responsif. Pertahankan informasi kartu yang sudah ada kecuali nomor kebun (contoh **No. 025**), luas kebun (contoh **1.000 m²**), dan populasi pohon (contoh **0 pohon**). Seluruh kartu menjadi satu target untuk membuka kebun; jangan tambahkan tombol **Lihat detail** terpisah. Rincian lain tetap tersedia pada halaman detail atau ringkasan yang memang membutuhkannya.

## 7. Kebutuhan Nonfungsional

- Server wajib menerapkan autentikasi, RBAC, organisasi, dan territorial scoping pada list, detail, create, update, dan delete.
- Pencarian tidak boleh memperluas cakupan akses; paginasi dan hasil pencarian hanya mencakup data yang dapat diakses pengguna.
- Form dan daftar harus berfungsi pada lebar layar ponsel dan desktop, mendukung keyboard, pembaca layar, dan dark mode sesuai Design Spec.
- Tidak ada aksi hapus tanpa penjelasan dan konfirmasi; UI memberi alternatif aman saat data punya dependensi.
- Respons pencarian tidak memuat semua record sekaligus. Penggunaan target performa PRD dasar tetap perlu dibuktikan dengan pengujian pada dataset/beban yang disepakati.

## 8. Dampak dan Ketergantungan Implementasi

Kondisi implementasi yang telah diverifikasi menunjukkan `RegisterRequest` owner saat ini mewajibkan `garden` dan mengharuskan village atau block (ID yang ada atau pembuatan baru); transaksi registrasi membuat account, owner profile, wilayah, dan garden sekaligus. Tabel `gardens.block_id` wajib dan `GardenRequest` create juga mewajibkan `block_id`. Karena itu, perubahan alur registrasi ke account-first/dashboard-location **memerlukan perubahan backend/API** agar akun dapat dibuat tanpa kebun dan agar pembuatan kebun di dashboard tetap memasang hubungan owner dengan benar. Jangan menyimpan kebun tanpa blok atau memperlakukan akun tanpa kebun sebagai transaksi sukses pendaftaran kebun.

Data luas, umur, status, varietas, relasi owner, serta garden list/detail telah memiliki dasar pada schema/model/resource, tetapi format agregasi yang diminta belum seluruhnya disediakan pada resource garden. Implementasi list/detail memerlukan kontrak agregasi yang backward-compatible atau endpoint detail yang sesuai. Perubahan permission/scope atau bentuk payload harus melalui Impact Analysis, security review, dan persetujuan sebelum implementasi sesuai governance.

## 9. Kriteria Penerimaan

- [ ] Registrasi owner dapat diselesaikan tanpa memilih desa atau blok.
- [ ] Setelah login, owner tanpa kebun melihat CTA untuk mendaftarkan kebun melalui dashboard.
- [ ] Tahap awal hanya meminta desa, blok, nomor kebun, dan nama kebun; data pelengkap tidak memenuhi layar awal.
- [ ] Nomor kebun manual ditampilkan tiga digit; nomor otomatis dimulai dari 100 bila input kosong dan unik dalam blok.
- [ ] Form pembuatan kebun Petani tidak menampilkan longitude/latitude.
- [ ] Setelah sukses, layar menampilkan **Lihat kebun**; luas dan patokan diisi dari alur pelengkapan data.
- [ ] Luas kebun memakai satuan meter persegi sesuai keputusan penyimpanan yang disepakati.
- [ ] Blok yang tersedia sesuai dengan desa yang dipilih.
- [ ] Daftar menampilkan nama kebun, luas, desa, blok, owner, jumlah pohon dan ringkasan aktif/nonaktif.
- [ ] Detail memungkinkan pengguna meninjau umur dan varietas pohon per pohon serta status yang tersedia.
- [ ] Umur yang tidak diketahui dan data kebun yang kosong diberi label, bukan angka/nilai rekaan.
- [ ] Owner A tidak dapat memperoleh daftar/detail/mengubah/menghapus kebun owner B bila tidak memiliki relasi kepemilikan aktif ke kebun tersebut.
- [ ] Dua owner yang sama-sama tercatat aktif pada satu kebun dapat melihat kebun itu sesuai izin masing-masing.
- [ ] Search dan filter tidak mengembalikan data di luar scope dan dapat digunakan pada viewport mobile dan desktop.
- [ ] Ubah/hapus/add mengikuti permission server; penghapusan kebun dengan pohon terdaftar ditolak dengan penjelasan yang berguna.
- [ ] Kegagalan memuat, menyimpan, mengubah, atau menghapus memberikan status yang jelas tanpa kehilangan input atau membocorkan data.

## 10. Hal yang Perlu Dipastikan Sebelum Implementasi

1. Apakah semua akun owner dapat langsung aktif, atau ada proses persetujuan/aktivasi? PRD dasar masih menandai akses login khusus owner sebagai perlu konfirmasi.
2. Apakah daftar **Kebun** menampilkan owner aktif saja atau histori owner juga? Usulan awal: owner aktif pada daftar, histori pada detail bila diizinkan.
3. Apakah pencarian lintas nama kebun, desa, blok, dan owner akan didukung oleh endpoint yang sama?
4. Apakah semua kategori status pohon yang terverifikasi tetap dipakai, dan apakah pengelompokan nonaktif = semua status selain `active` disetujui?
5. Ketika owner menghapus kebun tanpa pohon, apakah soft delete yang ada sudah sesuai kebijakan produk?
