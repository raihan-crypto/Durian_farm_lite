# Product Design Spec — Durian Farm

- **Status**: `DRAFT` (rancangan UX/UI lintas modul; acuan implementasi web & mobile)
- **Versi**: 2.4
- **Tanggal**: 2026-12-16
- **PRD**: [`PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md)
- **Design system dasar**: [`DESIGN_SPEC.md`](./DESIGN_SPEC.md)
- **Landing page publik**: [`LANDING_PAGE_DESIGN_SPEC.md`](./LANDING_PAGE_DESIGN_SPEC.md)
- **ID dan kode wilayah target**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md)
- **Panduan proyek**: [`UI_UX_GUIDELINES.md`](../../../durian-farm-api/docs/UI_UX_GUIDELINES.md)
- **Workspace Admin**: [`ADMIN_WORKSPACE_UX_DESIGN_SPEC.md`](./ADMIN_WORKSPACE_UX_DESIGN_SPEC.md) — target khusus penyederhanaan UX Admin; verifikasi permission dan route terhadap runtime.
- **Sesi login web**: [`../security/WEB_LOGIN_SESSION_SPEC.md`](../security/WEB_LOGIN_SESSION_SPEC.md) — alur pesan sesi berakhir, peringatan idle, dan sinkronisasi status antar-tab untuk Admin/Petani.

> Dokumen ini menjelaskan perilaku layar dan interaksi untuk kapabilitas dalam PRD. Gunakan design system dasar untuk palet, tipografi, aksesibilitas, dan dark mode. Semua aksi tetap tunduk pada permission dan territorial scope server.

> **Tahap penyegaran UI:** dokumen ini mencakup dua role, tetapi iterasi desain dan implementasi pertama berfokus pada **panel Petani**. Panel Super Admin tidak termasuk pekerjaan tahap ini dan ditinjau pada tahap terpisah. Profil yang telah diketahui: pengguna berusia sekitar 20–35 tahun, percaya diri menggunakan aplikasi digital, mengakses Petani melalui aplikasi mobile dan web, termasuk web dari HP atau laptop; Petani dapat berada di kebun saat memakai HP. Frekuensi tugas dan masalah per halaman belum tervalidasi karena aplikasi belum digunakan secara rutin. Karena itu, prioritaskan tata letak ringan dan hierarki jelas tanpa mengarang kebiasaan atau menyembunyikan fungsi penting.

## 1. Tujuan dan prinsip UX

Durian Farm harus membantu orang menyelesaikan pekerjaan sehari-hari tanpa harus memahami istilah teknis sistem. Gunakan pola yang sama lintas modul, tampilkan detail saat diperlukan, dan bantu pengguna menghindari kesalahan melalui urutan, batasan pilihan, serta feedback yang tepat.

1. **Mudah dipahami dan diselesaikan.** Satu tujuan utama per layar; judul dan tombol menyebut tindakan yang nyata.
2. **Progres terlihat.** Stepper hanya untuk tugas multi-tahap yang benar-benar diperlukan. Sebutkan langkah, bukan persentase dekoratif.
3. **Progres bermakna.** Beri pengakuan ringkas setelah sub-tugas selesai. Jangan memakai poin, lencana, confetti, atau gamifikasi untuk tugas administrasi.
4. **Sukses jelas.** Bedakan akun tersimpan, kebun tersimpan, catatan tersimpan lokal, dan catatan tersinkron ke server.
5. **Tetap singkat.** Gunakan prefill, pilihan kontekstual, detail progresif, dan hindari meminta ulang data yang telah diketahui.
6. **Bantu mencegah kesalahan.** Desa membatasi pilihan blok; sesi panen membatasi pohon yang dapat dipilih; status/wilayah diperlihatkan sebelum simpan.
7. **Jaga kepercayaan.** Jangan mengarang angka, status, data kosong, klaim, atau persetujuan. Pertahankan data saat error.
8. **Akses untuk semua umur.** Teks nyaman, kontras kuat, kontrol sentuh besar, bahasa sederhana, dukungan keyboard dan pembaca layar.

### 1.1 Prinsip penyegaran panel Petani

- Buat tampilan bernuansa perkebunan yang terasa modern dan profesional untuk pengguna usia 20–35 tahun. Gunakan identitas visual yang sudah dimiliki Durian Farm sebagai titik awal; jangan mengganti seluruh palet atau menetapkan font baru tanpa memeriksa [`DESIGN_SPEC.md`](./DESIGN_SPEC.md) dan aset yang tersedia.
- Layani tiga konteks penggunaan: aplikasi mobile saat Petani berada di kebun, web pada HP, dan web pada laptop. Web harus responsif; jangan menganggap aplikasi mobile dan web memiliki ukuran layar atau pola input yang sama.
- Pada layar HP di lapangan, letakkan konteks kebun/pohon dan tindakan utama dekat dengan konten yang sedang dikerjakan. Jaga kontrol mudah disentuh, teks terbaca, dan formulir tidak melebar atau memerlukan scroll horizontal.
- Kurangi kesan overload dengan menghapus pengulangan, mengelompokkan informasi berdasarkan tugas, dan memakai progressive disclosure untuk detail sekunder. Jangan mengurangi informasi penting, menyembunyikan aksi utama, atau menambah lapisan klik tanpa alasan tugas yang jelas.
- Pola tugas yang sering dipakai belum diketahui. Jangan mengurutkan ulang navigasi atau menjadikan fitur tertentu dominan atas dasar frekuensi yang diasumsikan. Pertahankan struktur fitur yang sudah disepakati; evaluasi prioritas setelah observasi penggunaan atau umpan balik nyata tersedia.
- Bedakan data kosong, data belum dilengkapi, loading, error, offline, dan perubahan yang belum tersinkron. Status sinkronisasi harus jujur saat Petani bekerja di kebun dengan jaringan terbatas.
- Satu layar memiliki satu fokus tindakan yang jelas. Ringkasan hanya memuat angka nyata dan relevan pada konteks yang dipilih; jangan mengisi ruang dengan kartu metrik atau grafik dekoratif.
- Validasi rancangan pada breakpoint ponsel, tablet, dan laptop, orientasi yang relevan, teks diperbesar, serta keadaan jaringan lambat/offline. Pertahankan akses keyboard pada web dan aksesibilitas sentuh pada mobile.

Tahap awal ini tidak mengubah role, permission, aturan bisnis, kontrak API, atau susunan fitur Petani yang sudah disepakati. Sebelum mengubah struktur besar, lakukan audit halaman Petani dan tandai keputusan yang belum dapat dipastikan dari dokumen sebagai asumsi untuk ditinjau.

## 2. Arsitektur navigasi

### Web untuk admin dan pengelola

- Dashboard sebagai tautan langsung.
- **Wilayah & Kebun:** Desa, Blok, Kebun.
- **Pohon & Perawatan:** Pohon, Varietas Durian, Pengukuran, QR, Produk Pertanian, Pemupukan, Penyemprotan, Pembungaan dan Perkembangan Buah.
- **Panen:** Musim Panen, Sesi Panen, Hasil Panen, Laporan jika route tersedia.
- **Administrasi:** Petani, Organisasi, Pengguna, Role/Permission, Audit Log, Log Sinkronisasi, Pusat Data Terhapus.

Kelompok menu mengikuti [`ADMIN_WORKSPACE_UX_DESIGN_SPEC.md`](./ADMIN_WORKSPACE_UX_DESIGN_SPEC.md), dicocokkan dengan route dan permission runtime, serta disembunyikan jika tidak memiliki item yang dapat diakses. Dashboard selalu terlihat; maksimal satu grup terbuka, dan grup route aktif terbuka otomatis. Sidebar tidak ciut secara default; pada layar kecil gunakan drawer yang dapat dibuka dengan tombol berlabel. Jangan membuat route baru hanya untuk mengisi kelompok.

### Mobile untuk tenaga kerja lapangan

- Beranda/Tugas
- Kebun dan Blok Saya
- Pohon
- Catat aktivitas
- Panen
- Sinkronisasi dan Profil di **Lainnya**

Jangan membawa menu organisasi, role, audit, katalog master, dan pengaturan admin ke navigasi petugas lapangan kecuali permission dan kebutuhan produk memang memerlukannya.

## 3. Layar dan interaksi bersama

### 3.1 Header dan konteks

- Tampilkan judul halaman, breadcrumb di web, dan lokasi aktif bila relevan.
- Pada flow kebun/pohon, tampilkan konteks desa → blok → kebun tanpa meminta pengguna memilihnya ulang di setiap form.
- Aksi primer tampil satu kali di posisi konsisten. Aksi destruktif berada dalam menu sekunder.
- Perpindahan konteks yang berisiko kehilangan draft harus meminta pilihan yang menjelaskan akibatnya.

### 3.2 Daftar, cari, dan filter

- Desktop: pencarian utama di toolbar sebelum tabel; filter relevan berkelompok; tabel berkolom inti dan pagination.
- Mobile: kolom pencarian lebar penuh; filter sekunder dilipat menjadi panel **Filter**; daftar berupa kartu ringkas; detail dibuka di layar khusus.
- Beri label pencarian permanen, placeholder contoh yang membantu, aksi hapus kata kunci, loading, hasil, error, dan empty state.
- Hasil dan jumlah selalu mengikuti cakupan server. Search/filter tidak boleh membuka akses baru.
- Debounce boleh digunakan untuk pencarian langsung; jangan mengirim request pada setiap ketukan tanpa kendali. Enter tetap menjalankan pencarian desktop dan keyboard mobile dapat menutup dengan aksi Search.
- Filter aktif ditampilkan sebagai chip yang dapat dilepas. Tombol **Reset filter** hanya muncul ketika filter memang aktif.

### 3.3 Detail dan histori

- Halaman detail mengutamakan identitas dan status entitas, lalu informasi inti dan tab/bagian histori.
- Histori memakai urutan kronologis, tanggal dan petugas terbaca, serta tipe rekaman jelas.
- Data opsional yang kosong ditampilkan sebagai **Belum tercatat** atau **Belum tersedia**; jangan gunakan nol untuk menggantikan data yang tidak diketahui.
- Perubahan yang membuat histori lama tetap harus terlihat di histori/peristiwa, sesuai perilaku domain.

### 3.4 Form dan feedback

- Satu kolom per baris pada mobile; label di atas field; satuan dekat input angka.
- Tandai field wajib secara tekstual. Field opsional yang tidak penting disembunyikan di detail tambahan atau dihilangkan.
- Pilihan hierarkis dan dependensi memakai pilihan yang telah difilter; jangan menampilkan opsi yang salah konteks.
- Validasi dekat field, ringkasan masalah di atas bila lebih dari satu, fokus ke error pertama, dan pertahankan nilai input.
- Tombol submit mengunci submit ganda dan memperlihatkan progres jika perlu.
- Notifikasi sukses tidak menggantikan status permanen pada data yang tersimpan. Sukses server baru diumumkan setelah server mengonfirmasi.

## 4. Registrasi, login, dan onboarding owner

### Registrasi account-first

Form akun menampilkan hanya data yang wajib sesuai role yang tersedia. Untuk owner/petani:

`Pilih peran → isi data akun → buat akun → masuk ke dashboard → Daftarkan kebun`.

- Jangan meminta desa, blok, atau data kebun saat membuat akun.
- Sukses akun menggunakan copy **Akun berhasil dibuat**. Jangan menyebut kebun tersimpan pada saat ini.
- Dashboard tanpa kebun menampilkan satu CTA **Daftarkan kebun** dan penjelasan singkat.
- Form awal kebun hanya meminta nama kebun; record langsung tercatat tanpa status Draft. Lokasi, Desa, Blok, dan luas dilengkapi kemudian melalui fitur **Lengkapi data** yang sudah ada.
- Setelah server mengonfirmasi pembuatan, tampilkan toast singkat dan tetap di dashboard. Kartu kebun baru muncul dengan penanda **Lokasi belum lengkap** dan akses **Lengkapi data**. Jangan tampilkan layar sukses atau tombol **Lihat kebun** yang terpisah.

Role tenaga kerja dan pemerintah desa hanya melihat field/opsi yang memang dibutuhkan registrasinya. Form tidak boleh membolehkan pengguna memilih role admin/super admin. Rincian alur pemulihan password atau verifikasi email hanya dimasukkan jika fitur tersedia dan ditetapkan PRD.

Jika server menonaktifkan/menghapus akun, sesi yang sudah ada tidak boleh terus memberi kesan akses aktif. Beri pesan bahwa akses akun sudah berakhir, kembalikan ke login, dan cegah pengiriman antrean offline dari akun yang tidak lagi valid.

## 5. Kebun dan wilayah

### Daftar Kebun Saya / Daftar Kebun

- Petani/owner melihat hanya kebun dengan relasi kepemilikan aktif; bila ada beberapa owner aktif pada kebun yang sama, masing-masing dapat melihat sesuai permission.
- Petugas melihat area penugasan. Pemerintah desa melihat wilayah terkait. Admin melihat daftar sesuai permission dan organisasi.
- Search tersedia di desktop dan mobile dengan empty state berbeda untuk akun tanpa kebun dan kata kunci tanpa hasil.
- Ringkasan tabel desktop: nama kebun, desa/blok, owner aktif, luas, total pohon, aktif/nonaktif, aksi.
- Kartu mobile: nama kebun, desa/blok, luas, jumlah pohon aktif/nonaktif, tombol **Lihat detail**.

### Detail kebun

Bagian utama: nama, luas, alamat/lokasi sesuai izin, desa, blok, pemilik aktif, dan status kelengkapan lokasi. Hanya kode Desa yang dapat ditampilkan; kode Kebun tidak ditampilkan. Peta dapat ditampilkan bila koordinat/peta tersedia dan izin mengizinkan, tetapi label lokasi teks tetap disediakan. Bagian pohon menampilkan jumlah, status, varietas, dan daftar pohon dengan umur/status/varietas.

- **Ubah kebun** hanya tersedia untuk pengguna yang memiliki permission dan scope.
- **Tambah pohon** berada pada bagian Pohon, bukan digabung ke form kebun.
- **Hapus kebun** butuh konfirmasi saat diminta dan menjelaskan jika ada pohon sehingga penghapusan ditolak.
- Pohon yang memiliki histori tidak dapat dihapus; sarankan perubahan status bila aturan bisnis membolehkan.
- Perubahan hubungan owner/tenaga kerja hanya muncul untuk permission yang sesuai. Tampilkan hubungan aktif dan periode secara jelas.
- Admin mengelola profil owner dan tenaga kerja pada modul Pelaku, lalu menghubungkannya ke kebun/blok melalui layar Penugasan/Kepemilikan; jangan menempatkan pengelolaan profil ke form kebun.
- Petugas mobile menemukan daftar kebun/blok tugas dari **Kebun dan Blok Saya** tanpa perlu mencari seluruh wilayah.

### Desa dan blok

- Daftar operasional Desa menampilkan nama, konteks administratif, dan ringkasan Blok/Kebun yang relevan. Pemilih Desa Petani hanya menampilkan dan mencari nama setelah parent dipilih. Tabel Katalog Referensi Admin menampilkan satu kolom Kode Referensi dan Wilayah Administratif; ID hash tidak ditampilkan.
- Blok list menampilkan nama, desa, status persetujuan, ringkasan kebun, dan penugasan bila diizinkan.
- Daftar Desa, Blok, dan Kebun menampilkan pencarian serta satu tombol **Filter**. Panelnya menyediakan wilayah bertingkat dari data operasional terpakai dalam scope akses, opsi relevan sesuai halaman, chip yang dapat dihapus, dan Reset; detail ada di [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md).
- Permintaan blok oleh pemerintah desa menampilkan status **Menunggu**, **Disetujui**, atau **Ditolak** dengan pemilik tindakan berikutnya (desa/admin) secara jelas.
- Detail pengajuan memperlihatkan desa, nama blok, pemohon, tanggal pengajuan, dan aksi admin yang tersedia. Sebelum menyetujui penghapusan, tampilkan akibat soft delete. Untuk pengajuan penambahan yang ditolak, UI mengikuti aturan final setelah konflik pada PRD/BUSINESS_RULES diselesaikan; jangan menampilkan opsi permanent delete sebelum disetujui.
- Perubahan nama/lokasi tidak mengganti ID. Hanya kode Desa yang dapat diperbarui sesuai sumber resminya; perubahan tidak mengubah kode turunan karena Blok/Kebun/Pohon tidak memiliki kode tampilan.
- Hapus desa/blok yang memiliki data turunan ditolak dengan alasan; jangan menyiratkan cascade delete.

## 6. Pohon, varietas, pengukuran, foto, dan QR

### Daftar dan detail pohon

- Daftar dapat dicari berdasarkan identitas/nama pohon; filter kebun, varietas, dan status muncul bila relevan.
- Detail menampilkan identitas pohon, kebun/lokasi, varietas, tanggal/umur tanam, status, foto, QR, pengukuran terbaru, dan akses ke histori.
- Status pohon ditulis sebagai label dan teks; jangan menyandarkan arti pada warna saja.
- Buat/ubah pohon mengelompokkan identitas, varietas/tanggal tanam, status/lokasi, dan media. Field tidak terpakai tidak ditampilkan.
- ID hash otomatis bersifat internal dan tidak ditampilkan sebagai kode operasional.
- ID internal pohon tidak ditampilkan. Kode identifikasi pohon ringkas dapat ditampilkan di detail pohon dan label QR; formatnya `[KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]`. Kode berubah mengikuti varietas/lokasi, sedangkan ID internal pohon tetap stabil.
- Pengukuran adalah aksi **Tambah pengukuran** yang menghasilkan histori, bukan form untuk menimpa nilai lama. Minimal satu ukuran harus diisi.

### Varietas dan foto

- Katalog varietas menggunakan pencarian, nama jelas, dan foto/asal jika tersedia.
- Daftar Varietas menggunakan satu aksi **Selengkapnya** untuk membuka detail; tombol **Edit** berada di detail. Jika penghapusan didukung pada runtime, tombol **Hapus** juga berada di detail dan mengikuti permission serta dependency guard.
- Foto menunjukkan preview, **Ambil ulang/Pilih foto lain**, progress, dan status tersimpan/upload tertunda.
- Error upload tidak membuang form atau catatan terkait.

### Kategori dan produk pertanian

- Daftar kategori/produk memakai pencarian dan status aktif/nonaktif; tampilkan nama, merek, bahan aktif, satuan, dan kategori jika datanya tersedia.
- Daftar Produk (`/products`) memakai satu aksi **Selengkapnya** yang membuka halaman detail. Tombol **Edit** dan **Hapus** tidak tampil pada daftar; tempatkan tindakan yang diizinkan di detail.
- Halaman detail Produk mengikuti pola dan struktur informasi halaman detail Varietas, serta memperlihatkan deskripsi dan pemakaian pada catatan aktivitas terkait sesuai izin.
- Form produk mengelompokkan identitas, kategori, merek/bahan aktif, satuan, status, dan deskripsi. Hilangkan field yang tidak digunakan oleh tipe produk.

### QR Code

- Pada detail pohon, QR memiliki state **Aktif/Nonaktif**, aksi **Lihat QR**, **Unduh QR**, dan **Buat ulang QR** bila diizinkan.
- Regenerasi menjelaskan bahwa QR lama tidak lagi menjadi rujukan, lalu meminta konfirmasi karena efeknya nyata.
- Pengelolaan kode Desa dan QR tampil sebagai tugas admin terpisah, bukan tombol di form pohon. Sebelum mulai, tunjukkan jenis operasi dan cakupan pilihan; setelah selesai tampilkan jumlah berhasil/gagal dan tautan ke hasil per item bila tersedia.
- Hasil cetak/unduhan mempertahankan QR fisik 40–43 mm dengan quiet zone minimal empat modul, kontras tinggi, dan token privat yang tidak dicetak. Untuk label outdoor, modul diarahkan lebih tebal/padat melalui styling di dalam kisi QR asli; jangan melakukan dilation atau mengubah matriks data. Arah ini masih DRAFT dan wajib diuji scan dari cetakan sebelum disetujui. Kode label dicetak di kanan QR dengan awalan 1–3 huruf pada baris atas dan nomor urut 2 digit (`01–99`) pada baris bawah; kedua baris rata tengah seperti contoh pengguna. Detail parameter ada di [`TREE_PRINTED_LABEL_SPEC.md`](./TREE_PRINTED_LABEL_SPEC.md).
- Dari Dashboard Kebun Petani, aksi **Cetak label QR** menghasilkan lembar label untuk pohon dalam kebun aktif saja. Gunakan komposisi fisik yang ditetapkan [`TREE_PRINTED_LABEL_SPEC.md`](./TREE_PRINTED_LABEL_SPEC.md): kartu ID-1 landscape padat, QR proporsional di kiri, dan blok kode dua baris di kanan (awalan 1–3 huruf di atas, nomor 2 digit di bawah). Terapkan layout sama pada preview desktop/mobile dan hasil cetak Admin/Petani. Pengguna memilih kertas A3, A3+, A4, atau A5; orientasi halaman awal memaksimalkan kapasitas kartu tanpa mengubah ukuran label. Kartu tersusun tanpa gutter (jarak 0 mm) dengan satu garis potong tipis bersama. Preview menunjukkan orientasi, kapasitas per halaman, dan jumlah halaman. Query harus menerapkan scope akses Petani. Sediakan keadaan kosong saat kebun belum memiliki pohon dan keadaan error yang dapat dicoba ulang.
- Kartu pohon yang data tanamnya belum lengkap menampilkan ikon dan label teks **Data tanam belum lengkap** secara konsisten pada daftar pohon Dashboard Kebun dan Dashboard Pohon; kartu tetap membuka detail pohon untuk melengkapi datanya.
- Halaman publik QR tidak menampilkan navigasi admin, PII, koordinat presisi, atau ID internal. Error token netral dan tidak membocorkan status privat pohon.

## 7. Aktivitas perkebunan

Form aktivitas dimulai dari konteks yang sudah diketahui. Pengguna memilih satu jenis kegiatan, lalu hanya melihat field terkait.

- **Pemupukan:** tanggal, cakupan/pohon sesuai aturan, metode, produk, dosis dan satuan, catatan/foto opsional.
- **Penyemprotan:** tanggal, cakupan/pohon, metode, produk, dosis dan satuan, catatan/foto bila tersedia.
- **Pembungaan:** tanggal, target, jumlah bunga, status yang tersedia, catatan/foto bila tersedia.
- **Perkembangan buah:** tanggal, target, tahap, jumlah buah bila tersedia, catatan/foto bila tersedia.
- Tombol **Tambah produk** menambahkan baris produk tanpa mengulang data umum.
- Sukses append-only menyatakan catatan baru telah tersimpan; detail lama tetap tersedia di histori.
- Daftar aktivitas dapat difilter berdasarkan kebun, pohon, jenis, periode, dan petugas sesuai kebutuhan/izin.

## 8. Panen dan laporan

- Musim panen tampil sebagai daftar dengan status lifecycle. Detail musim berisi sesi dan ringkasan yang tersedia.
- Sesi dibuat/dikelola pada konteks kebun dan musim. Jika hanya ada satu pilihan valid, gunakan nilai awal tetapi tampilkan konfirmasi konteks.
- Catatan panen berfokus pada pohon, jumlah buah, dan berat total. Grade hanya ditampilkan bila diaktifkan.
- Validasi konsistensi sesi/kebun/pohon muncul dekat pilihan yang bermasalah.
- Pengiriman berulang dicegah dengan status submit; konflik menampilkan ringkasan data server dan tindakan yang didukung.
- Dashboard/laporan menampilkan angka dengan label, unit/periode, serta filter jelas. Grafik hanya dipakai bila membantu menjawab pertanyaan operasional.
- Dashboard panen menampilkan berat panen menurut sesi terbaru dalam tren yang mudah dibaca, disertai periode dan unit; tampilkan daftar catatan panen terbaru dalam jumlah terbatas. Jangan menampilkan grafik tanpa rentang waktu atau sumbu/unit.
- Export memiliki ringkasan filter yang sedang digunakan sebelum memulai proses; file siap diunduh setelah server menyelesaikan ekspor.

## 9. Dashboard, cuaca, dan IoT

### Dashboard

- Tampilkan ringkasan jumlah desa, blok, kebun, pohon, petani, tenaga kerja, dan panen yang relevan dengan role/scope. Gunakan 4–6 kartu utama; metrik sisanya ditampilkan dalam ringkasan lanjutan agar layar tidak padat.
- Tampilkan tren berat panen berdasarkan sesi terbaru dengan periode dan satuan yang jelas, serta daftar catatan panen terbaru.
- Admin yang berizin dapat melihat ringkasan status sinkronisasi mobile dan membuka daftar log; petani/publik tidak melihat metrik operasional yang tidak relevan.
- Petani owner tanpa kebun: satu empty state dan CTA **Daftarkan kebun**. Jangan menampilkan angka nol sebagai kesalahan atau menampilkan data pengguna lain.
- Aktivitas terbaru dibatasi; **Lihat semua** membuka daftar dengan filter yang sesuai.
- Tanggal/periode dan scope data selalu terlihat. Jangan memakai metrik dekoratif.

### Cuaca

- Tampilkan lokasi umum kebun, waktu pembaruan, kondisi saat ini/prakiraan yang tersedia.
- Cache lama diberi waktu yang jelas; kegagalan provider menunjukkan keadaan data tidak tersedia dan opsi coba lagi bila sesuai.

### IoT

- Tampilkan perangkat dan waktu telemetry terakhir; gunakan badge **Aktif/Tidak aktif/Terakhir terlihat** sesuai data.
- Jangan tampilkan tombol kendali perangkat/irigasi dalam rancangan ini; PRD menyatakan kontrol IoT operasional di luar cakupan.
- Data telemetri menampilkan perangkat, nilai/unit, dan waktu pembacaan; kondisi tidak tersedia dibedakan dari nilai nol.

## 10. Pengguna, organisasi, role, audit, dan Trash Bin

- Tabel administrasi memakai pencarian, pagination, filter role/status, dan kolom inti. Jangan menampilkan hash, token, atau data rahasia.
- Form user/role dikelompokkan menurut akun, organisasi, status, role, dan permission. Perubahan role menjelaskan dampak akses sebelum simpan.
- Operasi yang menyentuh role super admin dibatasi sesuai hierarki; UI tidak menampilkan opsi yang tidak dapat dilakukan.
- Audit log bersifat baca-saja bagi pengguna yang berizin; sediakan filter tanggal/aktor/aksi dan halaman detail perubahan yang menyamarkan rahasia.
- Akses audit, Trash Bin, restore, dan purge dibatasi pada super admin sesuai usulan PRD; aturan final role harus cocok dengan matriks keamanan yang disetujui.
- Log sinkronisasi admin menampilkan waktu, pengguna/perangkat, ringkasan batch, jumlah berhasil/gagal/konflik, serta detail item yang aman ditampilkan.
- Trash Bin menampilkan jenis objek, identitas, tanggal hapus, serta status dependency. **Pulihkan** dan **Hapus permanen** dipisahkan; hapus permanen memerlukan konfirmasi eksplisit dan alasan/retensi yang jelas.
- Jika objek memiliki dependensi aktif, jelaskan mengapa tidak dapat dihapus/dipulihkan dan jangan melakukan tindakan cascade tanpa persetujuan domain.
- Proses retensi otomatis tidak memunculkan tindakan kepada pengguna biasa; hasilnya dapat ditelusuri melalui audit/riwayat administratif yang berizin.
- Halaman maintenance bila memang dibuka sebagai UI menampilkan status run cuaca, prune data, dan cleanup token tanpa membocorkan secret. Aksi QR/kode massal hanya tampil kepada role yang disetujui.

## 11. Mobile offline dan sinkronisasi

- Banner/status koneksi ringkas berada di lokasi konsisten, tidak menutup form.
- Beranda menampilkan jumlah item menunggu dan waktu sync terakhir jika tersedia.
- Form dapat disimpan offline dengan feedback eksplisit **Tersimpan di perangkat — menunggu sinkronisasi**.
- Halaman Sync mengelompokkan **Menunggu**, **Tersinkron**, **Gagal**, **Konflik**; hasil setiap item dapat dibuka.
- **Coba lagi** mengirim ulang operasi yang sama tanpa menggandakan transaksi. Data gagal tetap tersimpan.
- Daftar perubahan yang dipaginasi mempertahankan urutan/cursor yang stabil; tombstone soft-delete diberi pesan yang tidak membingungkan petugas.
- Konflik hanya menawarkan aksi yang ditetapkan kebijakan. Jangan menampilkan pilihan menimpa server tanpa aturan resmi.
- Sync tidak memblokir seluruh aplikasi. Foto memiliki status upload tersendiri dari status catatan bila prosesnya terpisah.

## 12. Pola responsif dan aksesibilitas

- Desktop: navigasi sidebar, tabel, filter inline, panel detail terpisah.
- Mobile: satu kolom, daftar kartu, aksi utama lebar/terjangkau, filter sekunder collapsible, form layar penuh.
- Target sentuh minimal 48 × 48 dp/px; aksi hapus tidak berdekatan dengan aksi utama.
- Isi dasar 16sp/px ekuivalen, label minimal 14sp/px, dukung skala teks 200% tanpa clipping.
- Kontras mengikuti WCAG 2.2 AA; fokus keyboard jelas. TalkBack/screen reader mendapat label, hint, status, dan urutan yang benar.
- Bahasa utama Bahasa Indonesia. Gunakan tanggal, angka, berat, luas, dan satuan lokal konsisten.
- Semua komponen dan state tersedia pada light dan dark mode dengan semantic tokens dari Design Spec dasar.

## 13. Status, kosong, gagal, dan sukses

| Keadaan | Copy/perilaku |
|---|---|
| Belum ada data | Jelaskan apa yang belum tersedia dan satu tindakan lanjut jika pengguna berizin |
| Data tidak ditemukan | Tawarkan hapus pencarian/filter; jangan menyebut akun kosong |
| Loading | Label ringan, pertahankan layout dan konteks |
| Validasi | Jelaskan field dan cara memperbaiki; pertahankan nilai lain |
| Gagal jaringan | Jelaskan apakah data lokal tersimpan; tawarkan coba lagi |
| Akses ditolak | Pesan netral tanpa mengungkap detail record di luar scope |
| Tersimpan lokal | Nyatakan belum tersinkron |
| Sukses server | Konfirmasi setelah server berhasil dan berikan aksi selanjutnya |
| Konflik | Bedakan data server/lokal dan hanya tampilkan penyelesaian yang didukung |

Jangan mengandalkan toast yang hilang untuk menyampaikan hasil penting.

## 14. Dark mode, anti-overload, dan gaya visual (*Botanical Field Ledger*)

- Gunakan warna/token dan aturan **Anti-AI-Slop** pada [`DESIGN_SPEC.md`](./DESIGN_SPEC.md) v2.0: kertas alami hangat (`#F7F6F2`), charcoal hutan (`#121613`), aksen hijau tua botani (`#2B593F` / `#8FC09E`), serta angka `tabular-nums`.
- **Anti-Overload pada Shell & Dashboard Web:**
  - **Sidebar tenang dengan profil & aksi keluar di kaki sidebar:** Identitas pengguna, peran aktif, tautan beranda publik, dan tombol **Keluar** ditempatkan rapi di bagian bawah sidebar — bukan tombol merah mencolok di kanan atas setiap halaman.
  - **Header halaman terbuka (*open editorial header*):** Sapaan/judul halaman, cakupan akses, dan tombol aksi utama diletakkan langsung di atas kanvas tanpa dibungkus kotak berbingkai tambahan.
  - **Strip metrik terpadu (*ledger strip*):** 4–6 indikator utama disusun dalam satu pita permukaan dengan pemisah *hairline* vertikal/horizontal tanpa garis warna-warni di atas tiap kartu.
  - **Tanpa kotak bersarang (*nested boxes*):** Rincian atribut kebun/pohon (`meta-grid`), baris status pohon, dan ringkasan aktivitas 30 hari memakai pemisah garis tipis atau daftar bersih, bukan kotak abu-abu di dalam kartu putih.
  - **Ikonografi vektor tipis (`1.5px stroke`):** Menggantikan karakter ASCII (`«`, `»`, `☰`, `⌂`) pada navigasi, pencari, filter, dan status.
- Tema default mengikuti sistem; pilihan Terang/Gelap/Sistem konsisten pada halaman login, admin, landing, dialog, chart, tabel, form, QR, dan state sinkronisasi.
- Gunakan transisi halus (`150–180ms`) dan hormati `prefers-reduced-motion`; tidak ada carousel otomatis, parallax, confetti, glassmorphism, atau gradien neon.

## 15. Matriks keterlacakan PRD

| Kelompok kebutuhan PRD | Bagian design spec |
|---|---|
| Auth, account-first registration, role/permission | 4, 10 |
| Desa, blok, kebun, kepemilikan, penugasan | 5 |
| Varietas, pohon, umur, status, pengukuran, QR, foto | 6 |
| Pemupukan, penyemprotan, pembungaan, perkembangan buah | 7 |
| Musim, sesi, hasil panen, laporan/export | 8 |
| Dashboard, cuaca, IoT | 9 |
| Audit, Trash Bin, retensi | 10 |
| Bootstrap, pull/push, konflik, offline | 11 |
| Migrasi ID hash, perubahan kode tampilan Desa, pengajuan blok, token revoked, retensi dan operasi terjadwal | PRD §4.1, §4.3–4.4, §4.9–4.11; business rules draft; [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md) |
| Kualitas, aksesibilitas, visual, responsif | 12–14 |

## 16. Kriteria penerimaan UX/UI

- [ ] Setiap aksi hanya terlihat dan berjalan untuk pengguna yang sesuai izin; server tetap menegakkan scope.
- [ ] Pengguna menyelesaikan alur inti tanpa memasukkan ulang konteks yang sudah dipilih.
- [ ] Form hanya memuat field yang relevan dan memiliki label, satuan, validasi, serta pemulihan yang jelas.
- [ ] Sukses akun, sukses kebun, simpan lokal, dan sukses server dibedakan.
- [ ] Detail pohon/aktivitas/panen tidak menghapus atau menyamarkan histori.
- [ ] Daftar dapat dicari dan dipaginasi pada desktop serta mobile tanpa akses lintas scope.
- [ ] Daftar Desa, Kebun, Produk, dan Varietas memakai satu aksi untuk membuka detail; Edit/Hapus tidak muncul di daftar dan hanya tersedia di detail sesuai permission.
- [ ] Detail Produk mengikuti pola halaman detail Varietas; kontrol Edit/Hapus tidak digandakan antara daftar dan detail.
- [ ] Ruang kerja Panen menampilkan satu baris tab yang tidak berulang di dalam konten section.
- [ ] QR publik tidak mengungkap PII atau koordinat presisi.
- [ ] Light/dark mode, skala teks besar, keyboard, screen reader, dan reduced motion berfungsi di semua state.
- [ ] Tidak ada klaim/angka/visual yang tidak didukung PRD atau data nyata.
- [ ] Aksi destruktif menjelaskan akibat dan mematuhi dependency guard.
- [ ] Dashboard menampilkan jumlah wilayah/pelaku/kebun/pohon, tren berat panen, catatan terbaru, dan status sync admin sesuai izin.
- [ ] Permintaan blok memperlihatkan status dan akibat tindakan; perilaku penolakan tidak diputuskan UI sebelum konflik business rule diselesaikan.
- [ ] Form aktivitas menampilkan dosis/satuan, jumlah bunga, dan jumlah buah hanya pada tipe yang relevan.
- [ ] Token dari akun nonaktif tidak dapat dipakai untuk submit; antrean lokal tidak dikirim menggunakan sesi yang sudah dicabut.
- [ ] Operasi QR/code massal menampilkan cakupan dan hasil per item; token privat tidak ditampilkan.
- [ ] Trash Bin dan operasi audit/purge hanya tersedia pada role final yang disetujui serta selalu menunjukkan status dependency.

## 17. Batas rancangan

Dokumen ini tidak menetapkan endpoint, skema database, aturan approval baru, kebijakan konflik baru, detail SLA, atau permission baru. Nilai tersebut mengikuti PRD, kontrak API, aturan bisnis, dan review lintas repository yang disetujui. Sebelum implementasi ulang dengan teknologi lain, tim harus memetakan requirement ke sumber data dan operasi layanan tanpa mengubah hasil bisnis secara diam-diam.
