# PRD Fitur — Kebun dan Wilayah

- **ID**: `FEAT-GARDEN-TERRITORY-01`
- **Status**: `DRAFT` (usulan; belum menjadi kontrak implementasi)
- **Versi**: 1.1
- **Tanggal**: 2026-12-05
- **Modul**: Registrasi Owner, Kebun, Wilayah, Pohon, Otorisasi
- **Repository terdampak saat implementasi**: specification, API, web; mobile bila daftar kebun/sync lokal ikut diubah
- **PRD dasar**: [`durian-farm-api/docs/PRD.md`](../../../durian-farm-api/docs/PRD.md)
- **Design spec**: [`DESIGN_SPEC.md`](../design/DESIGN_SPEC.md)
- **Aturan terverifikasi**: [`BUSINESS_RULES.md`](BUSINESS_RULES.md), [`RBAC_AND_SECURITY_MATRIX.md`](../security/RBAC_AND_SECURITY_MATRIX.md), [`API_CONTRACTS_V1.md`](../api/API_CONTRACTS_V1.md)
- **Target ID/kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md)
- **Pola filter dan tampilan referensi**: [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md)

> Dokumen ini adalah PRD fitur tambahan untuk kebutuhan Kebun dan Wilayah. Dokumen ini tidak mengubah PRD dasar sampai ditinjau dan disetujui. Status `DRAFT` juga berarti dampak pada role, kontrak API, dan onboarding perlu dianalisis sebelum implementasi.

## 1. Latar Belakang

Owner baru perlu menyelesaikan pembuatan akun dengan singkat. Pemilihan desa dan blok dipindahkan dari formulir registrasi awal ke dashboard setelah akun berhasil dibuat. Setelah lokasi kebun lengkap, pengguna membutuhkan daftar **Kebun** yang dapat dicari, dibuka untuk melihat rincian, dan dikelola sesuai izin.

Kartu daftar kebun memperlihatkan nama kebun dan konteks Desa · Blok bila tersedia; detail kebun menyediakan informasi pemilik, luas, serta ringkasan pohon. Data harus tetap terisolasi: Petani hanya melihat kebun yang termasuk scope akunnya. Otorisasi tetap diberlakukan di backend.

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
- Membuat kebun baru dengan data minimum, lalu memakai alur **Lengkapi data** yang sudah tersedia untuk mengisi lokasi administratif dan detail lainnya.

### Bukan Tujuan

- Mengubah hubungan pengelompokan Desa → Blok → Kebun → Pohon.
- Mengubah otorisasi atau memberikan akses lintas pemilik.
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

`Dashboard → Daftarkan kebun → isi Nama Kebun → Buat kebun → kebun tercatat dengan lokasi belum lengkap → Lengkapi data → tetapkan wilayah kanonik, Blok, dan luas m²`.

Pada tahap awal, satu-satunya isian wajib adalah **Nama Kebun**. Kebun langsung dibuat dan tercatat dalam scope Petani, tanpa status Draft. Form awal tidak meminta Nama Desa, Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok, luas, patokan/deskripsi, koordinat, atau kode/nomor. Tidak ada record Desa atau Blok yang dibuat dari tahap ini.

Setelah tersimpan, kebun tetap merupakan kebun dan ditandai **Lokasi belum lengkap** sampai data wajib dilengkapi. Tampilkan notifikasi singkat bahwa kebun berhasil dibuat dan arahkan Petani ke **Lengkapi data**; Petani tetap berada di dashboard tanpa layar sukses terpisah atau pilihan **Nanti saja**. Kartu kebun menyediakan akses untuk melengkapi data sekarang atau nanti. Gunakan kembali satu alur **Lengkapi data** untuk menetapkan Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok, luas (`m²`), serta patokan/deskripsi. Longitude/latitude tidak diminta pada versi ini. Kebijakan akses ke operasi kebun sebelum lokasi lengkap belum ditetapkan; lihat [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../design/FARMER_GARDEN_CREATION_FLOW_SPEC.md).

Petani memilih Desa dari katalog nasional bertingkat Provinsi → Kabupaten/Kota → Kecamatan → Desa. Untuk Desa yang mulai digunakan, sistem memastikan sedikitnya 30 Blok awal tersedia secara lazy dan idempoten; katalog nasional tidak dibackfill dengan Blok kosong. Kebun hanya dapat dikelompokkan pada Blok yang `village_id`-nya sama dengan Desa kanonik terpilih. Blok tampil aktif pada daftar utama Admin setelah memiliki kebun yang tidak dihapus; Desa tampil aktif setelah memiliki Blok terpakai. Rincian pemisahan katalog dan data operasional ada di [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](../design/NATIONAL_TERRITORY_CATALOG_SPEC.md).

Kebun dengan lokasi belum lengkap harus tetap terlihat dan dapat dibuka untuk melanjutkan pelengkapan. Izin terhadap pembuatan pohon, QR, pengukuran, aktivitas/perawatan, panen, laporan, dan operasi lain sebelum lokasi lengkap merupakan keputusan terbuka dan tidak boleh diasumsikan mengikuti aturan Draft runtime.

### 4.3 Cari dan lihat daftar/detail

`Kebun → cari/filter → pilih kartu → Dashboard Kebun`.

Dashboard Petani dan halaman Kebun menampilkan daftar kebun dalam kartu dengan komponen yang sama. Kartu menampilkan nama kebun, konteks Desa/Blok bila tersedia, dan status kelengkapan lokasi. Kebun dengan lokasi belum lengkap memiliki badge **Lokasi belum lengkap · Lengkapi data**. Jangan tampilkan kode/nomor kebun. Dashboard menampilkan informasi kebun sesuai izin dan keputusan akses operasional yang disepakati. Informasi yang belum tersedia ditampilkan sebagai **Belum tersedia**, bukan ditebak.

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
| `FR-GW-03` | Tahap awal hanya meminta nama Kebun; record kebun langsung dibuat tanpa status Draft dan tanpa membuat/menyimpan nama Desa sementara. Semua data lokasi/detail lain diisi pada satu alur **Lengkapi data**. |
| `FR-GW-04` | Nama Desa tidak dipakai sendirian untuk menggabungkan record; nama sama harus dapat dibedakan lewat konteks Provinsi, Kabupaten/Kota, Kecamatan, dan kode resmi bila tersedia. |
| `FR-GW-05` | Pembuatan kebun tidak meminta longitude atau latitude pada versi ini. |
| `FR-GW-06` | Kartu daftar menampilkan nama kebun dan konteks Desa · Blok bila tersedia; detail kebun memuat luas dalam meter persegi, desa, blok, status kelengkapan lokasi, owner aktif, dan ringkasan data pohon. Kode Kebun tidak ditampilkan. |
| `FR-GW-07` | Ringkasan pohon mencakup umur, jumlah total, jumlah aktif/nonaktif, dan varietas. Rincian tersedia pada detail/daftar pohon. |
| `FR-GW-08` | Umur pohon dihitung dari tanggal tanam atau umur tanam yang tercatat; jika tidak tersedia, UI menyatakan belum tersedia. |
| `FR-GW-09` | Status pohon rinci tidak disamarkan pada detail. |
| `FR-GW-10` | Varietas ditampilkan pada detail pohon; Petani tidak mendapat halaman master pengelolaan Varietas. |
| `FR-GW-11` | Owner bersama hanya dapat melihat kebun yang memiliki relasi kepemilikan aktif dan sesuai scope akun. |
| `FR-GW-12` | Pencarian kebun mendukung nama dan hasil yang dapat dipahami; pencarian tidak memperluas scope akses. |
| `FR-GW-13` | Daftar kebun mendukung pagination/daftar bertahap. Pencarian/filter mengembalikan pengguna ke halaman hasil pertama. |
| `FR-GW-14` | Setelah kebun dibuat, tampilkan notifikasi singkat dan tetap di dashboard; kartu kebun menunjukkan lokasi belum lengkap serta menyediakan akses **Lengkapi data**. Jangan tampilkan layar sukses terpisah. Kebijakan akses operasional sebelum lengkap masih perlu diputuskan. |
| `FR-GW-15` | Luas disimpan/ditampilkan dengan satuan kanonik m²; migrasi nilai lama hektare menggunakan konversi 1 ha = 10.000 m². |
| `FR-GW-16` | Penghapusan, perubahan, dan tindakan pohon tetap mengikuti permission serta dependency guard; kegagalan menjelaskan langkah lanjut tanpa membocorkan data. |
| `FR-GW-17` | Memilih kebun membuka Dashboard Kebun yang menampilkan Ringkasan & Cuaca, Info Kebun, Pohon, Catatan Kebun, dan Panen dalam konteks kebun aktif. |
| `FR-GW-18` | Cuaca tampil di Dashboard Kebun untuk kebun yang dipilih dan tidak tampil sebagai panel global pada Dashboard Petani. |
| `FR-GW-19` | Detail Pohon menyediakan Pengukuran & riwayat serta QR sesuai izin; kebun asal pohon terlihat jelas. |
| `FR-GW-20` | Aktivitas/Perawatan Petani menyediakan Penyiraman, Pemupukan, dan Pruning dengan field sesuai jenis serta sasaran satu pohon atau satu kebun; jenis Penyemprotan, Pembungaan, dan Perkembangan buah yang sudah tersedia tetap dipertahankan. |
| `FR-GW-21` | Panen dalam Dashboard Kebun menyediakan Sesi & catatan panen dan Laporan untuk kebun aktif. |
| `FR-GW-22` | `sync.access` adalah permission target bagi Petani untuk sinkronisasi dalam scope akun/kebun; UI tidak mengklaim aktif sebelum backend memberikan izin dan kontrak sync tersedia. |
| `FR-GW-23` | Form tambah kebun hanya meminta nama Kebun; kebun langsung tercatat tanpa status Draft. Dashboard menunjukkan lokasi belum lengkap dan menyediakan **Lengkapi data**. Izin operasi sebelum lokasi lengkap perlu diputuskan. |
| `FR-GW-24` | **Lengkapi data** menetapkan Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok anak dari Desa tersebut, dan luas m². Patokan/deskripsi opsional. Penyimpanan memperbarui relasi dan indikator kelengkapan lokasi. |
| `FR-GW-25` | Kartu kebun pada Dashboard Petani dan halaman Kebun memakai komponen yang sama; tampilkan nama dan konteks wilayah/status lokasi, tanpa kode/nomor kebun. Seluruh kartu menjadi target buka kebun. |
| `FR-GW-26` | Aksi Edit dan Hapus kebun berada pada detail kebun, bukan kartu daftar; penghapusan tetap tunduk pada izin, konfirmasi, dan dependency guard. |
| `FR-GW-27` | Izin operasi pohon, QR, pengukuran, aktivitas, panen, laporan, dan operasi domain lain untuk kebun dengan lokasi belum lengkap ditentukan sebelum implementasi. |
| `FR-GW-28` | Kebun dikelompokkan melalui FK Blok→Desa, bukan teks nama. Desa yang mulai digunakan memiliki minimal 30 Blok awal yang disiapkan lazy/idempoten; daftar Admin hanya menampilkan Desa/Blok yang memiliki kebun. |
| `FR-GW-29` | Halaman Kebun menampilkan pencarian nama dan satu tombol Filter. Panel filter memakai wilayah Desa → Blok dengan opsi hanya dari Kebun yang tidak dihapus, berlokasi valid, dan berada dalam scope akses; perubahan Desa membersihkan pilihan Blok. Kebun tanpa lokasi lengkap tetap dapat ditemukan di daftar/pencarian tanpa filter wilayah. |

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

Kartu kebun di Dashboard Petani, Dashboard Kebun/daftar Kebun memakai satu pola responsif. Jangan menampilkan nomor/kode kebun, luas, atau populasi pohon pada kartu. Tampilkan nama kebun, konteks Desa/Blok bila tersedia, dan penanda **Lokasi belum lengkap** bila diperlukan. Seluruh kartu menjadi satu target untuk membuka kebun; jangan tambahkan tombol **Lihat detail** terpisah. Rincian lain tetap tersedia pada halaman detail atau ringkasan yang memang membutuhkannya.

## 7. Kebutuhan Nonfungsional

- Server wajib menerapkan autentikasi, RBAC, organisasi, dan territorial scoping pada list, detail, create, update, dan delete.
- Pencarian tidak boleh memperluas cakupan akses; paginasi dan hasil pencarian hanya mencakup data yang dapat diakses pengguna.
- Form dan daftar harus berfungsi pada lebar layar ponsel dan desktop, mendukung keyboard, pembaca layar, dan dark mode sesuai Design Spec.
- Tidak ada aksi hapus tanpa penjelasan dan konfirmasi; UI memberi alternatif aman saat data punya dependensi.
- Respons pencarian tidak memuat semua record sekaligus. Penggunaan target performa PRD dasar tetap perlu dibuktikan dengan pengujian pada dataset/beban yang disepakati.

## 8. Dampak dan Ketergantungan Implementasi

Kondisi implementasi saat ini mendukung kebun Draft dengan `block_id` kosong dan nama Desa sementara. Target produk terbaru membuat kebun hanya dengan Nama Kebun, tanpa status Draft dan tanpa nama Desa sementara. Model penyimpanan backend/database untuk kebun sebelum Blok dipilih serta izin operasional selama lokasi belum lengkap masih perlu dirancang. Perluas backend/API dan satu form **Lengkapi data** yang sama untuk wilayah bertingkat, Desa kanonik, Blok, dan luas. Migrasi harus mempertahankan kebun runtime yang sudah ada. Detail teknis ada di [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md) dan [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../design/FARMER_GARDEN_CREATION_FLOW_SPEC.md).

Data luas, umur, status, varietas, relasi owner, serta garden list/detail telah memiliki dasar pada schema/model/resource, tetapi format agregasi yang diminta belum seluruhnya disediakan pada resource garden. Implementasi list/detail memerlukan kontrak agregasi yang backward-compatible atau endpoint detail yang sesuai. Perubahan permission/scope atau bentuk payload harus melalui Impact Analysis, security review, dan persetujuan sebelum implementasi sesuai governance.

## 9. Kriteria Penerimaan

- [ ] Registrasi owner dapat diselesaikan tanpa memilih desa atau blok.
- [ ] Setelah login, owner tanpa kebun melihat CTA untuk mendaftarkan kebun melalui dashboard.
- [ ] Tahap awal meminta Nama Kebun saja; kebun langsung tercatat tanpa status Draft dan tanpa Desa sementara.
- [ ] Dashboard menandai lokasi belum lengkap sampai wilayah kanonik, Blok yang benar, dan luas m² tersimpan. Kebijakan akses operasi sebelum lengkap sudah disepakati.
- [ ] Petani dapat menyelesaikan data administrasi dan Blok melalui alur **Lengkapi data** yang sudah tersedia.
- [ ] Kode wilayah Desa menjadi komponen kode identifikasi pohon ringkas; kode/nomor Blok dan Kebun tidak diminta sebagai input. Detail aturan kode pohon mengacu ke `ID_AND_TERRITORY_CODE_SPEC.md`.
- [ ] Form pembuatan kebun Petani tidak menampilkan longitude/latitude.
- [ ] Setelah kebun berhasil dibuat, notifikasi singkat muncul dan Petani tetap di dashboard; kartu kebun memberi akses **Lengkapi data**.
- [ ] Luas kebun memakai satuan meter persegi sesuai keputusan penyimpanan yang disepakati.
- [ ] Blok yang tersedia sesuai dengan Desa setelah lokasi dilengkapi.
- [ ] Daftar menampilkan nama kebun, luas, desa, blok, owner, jumlah pohon dan ringkasan aktif/nonaktif.
- [ ] Detail memungkinkan pengguna meninjau umur dan varietas pohon per pohon serta status yang tersedia.
- [ ] Umur yang tidak diketahui dan data kebun yang kosong diberi label, bukan angka/nilai rekaan.
- [ ] Owner A tidak dapat memperoleh daftar/detail/mengubah/menghapus kebun owner B bila tidak memiliki relasi kepemilikan aktif ke kebun tersebut.
- [ ] Dua owner yang sama-sama tercatat aktif pada satu kebun dapat melihat kebun itu sesuai izin masing-masing.
- [ ] Search dan filter tidak mengembalikan data di luar scope dan dapat digunakan pada viewport mobile dan desktop.
- [ ] Halaman Kebun hanya menampilkan pencarian nama dan satu tombol **Filter**; panelnya menyediakan pilihan Desa → Blok yang aktif/terpakai dan opsi kelengkapan lokasi bila status itu tersedia.
- [ ] Kebun tanpa lokasi lengkap tetap bisa ditemukan tanpa filter wilayah, tetapi tidak muncul sebagai pilihan wilayah.
- [ ] Ubah/hapus/add mengikuti permission server; penghapusan kebun dengan pohon terdaftar ditolak dengan penjelasan yang berguna.
- [ ] Kegagalan memuat, menyimpan, mengubah, atau menghapus memberikan status yang jelas tanpa kehilangan input atau membocorkan data.

## 10. Hal yang Perlu Dipastikan Sebelum Implementasi

1. Apakah semua akun owner dapat langsung aktif, atau ada proses persetujuan/aktivasi? PRD dasar masih menandai akses login khusus owner sebagai perlu konfirmasi.
2. Apakah daftar **Kebun** menampilkan owner aktif saja atau histori owner juga? Usulan awal: owner aktif pada daftar, histori pada detail bila diizinkan.
3. Apakah pencarian lintas nama kebun, desa, blok, dan owner akan didukung oleh endpoint yang sama?
4. Apakah semua kategori status pohon yang terverifikasi tetap dipakai, dan apakah pengelompokan nonaktif = semua status selain `active` disetujui?
5. Ketika owner menghapus kebun tanpa pohon, apakah soft delete yang ada sudah sesuai kebijakan produk?
6. Sumber nasional dan format kanonik kode/referensi Desa mana yang akan digunakan (lihat OD-02 pada ID spec)?
7. Apa algoritma/format ID hash, sumber resmi kode Desa nasional, dan model data kebun saat Blok belum dipilih?
