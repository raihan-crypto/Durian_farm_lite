# PRD Redesign Web — Sidebar dan Dashboard Durian Farm

- **Status**: `DRAFT` — revisi UI Petani disetujui sebagai target dokumentasi; implementasi belum diverifikasi.
- **Versi**: 0.4
- **Tanggal**: 2026-12-15
- **Cakupan**: informasi arsitektur sidebar web dan dashboard terautentikasi.
- **PRD induk**: [`PRD_SISTEM_DURIAN_FARM.md`](./PRD_SISTEM_DURIAN_FARM.md)
- **PRD domain terkait**: [`PRD_KEBUN_DAN_WILAYAH.md`](./PRD_KEBUN_DAN_WILAYAH.md)
- **Design Spec**: [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](../design/WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md)
- **Target ID/kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md)

> Cakupan revisi ini hanya UI web role `petani`. UI `super_admin` tidak diubah dan akan dibahas pada tahap berikutnya. Dokumen ini menetapkan target UX Petani; perubahan permission/backend seperti `sync.access` harus diselaraskan dan diverifikasi terpisah.

> **Revisi alur Petani:** Struktur Dashboard, Kebun, Pohon, Aktivitas/Perawatan, dan Panen pada §5–§8 menjadi acuan terbaru untuk UI Petani. Ketentuan sidebar Super Admin pada versi lama dokumen ini berada di luar cakupan revisi sekarang.

> **Revisi dashboard Petani:** Ringkasan agregat, kartu kebun, Dashboard Pohon, dan penyederhanaan form tambah pohon/kebun pada §6–§8 melengkapi alur Petani yang telah disetujui. Implementasi tetap perlu diverifikasi terhadap API dan permission yang tersedia.

> **Revisi UX Petani 15 Desember 2026:** Dashboard Petani dan Dashboard Kebun membantu pengguna mengetahui kondisi, menentukan prioritas, lalu langsung menuju tindakan yang sesuai. Pencatatan Aktivitas/Perawatan menggunakan alur kontekstual bertahap dengan field sesuai jenis aktivitas.

## 1. Latar Belakang

Petani perlu memilih kebun terlebih dahulu, lalu bekerja dalam konteks kebun tersebut. Pohon, pengukuran, QR, aktivitas, panen, laporan, dan cuaca harus selalu terikat pada kebun yang sedang dibuka agar pengguna tidak keliru memasukkan atau membaca data lintas kebun.

## 2. Tujuan

1. Menjadikan kebun sebagai konteks utama pengalaman web Petani.
2. Menempatkan cuaca pada dashboard kebun, bukan Dashboard Petani global.
3. Menjaga hubungan pohon, pengukuran, QR, catatan, dan panen dengan kebun yang dipilih.
4. Menggabungkan pemupukan, penyemprotan, pembungaan, dan perkembangan buah di **Catatan Kebun** dengan pilihan jenis catatan.
5. Mengurangi kebingungan dan pengulangan pemilihan kebun/pohon.

## 3. Batas Cakupan

- Revisi ini hanya mengubah dokumentasi target UI Petani; UI Super Admin belum menjadi bagian pekerjaan ini.
- Hak `sync.access` untuk Petani dicatat sebagai target permission produk, bukan klaim bahwa backend runtime sudah memberikannya.
- Jangan mengubah API, skema, atau permission backend hanya berdasarkan perubahan tata letak UI; ikuti kontrak dan proses perubahan terpisah.
- Jangan menampilkan data kebun di luar cakupan akun Petani.

## 4. Pengguna dan Batas Akses

| Pengguna | Informasi yang ditampilkan |
|---|---|
| `petani` | Kebun yang terhubung dengan akun, dan data pohon, catatan, panen, cuaca, serta sinkronisasi dalam scope kebun tersebut. |

UI mengatur affordance sesuai permission yang tersedia, tetapi backend tetap sumber otorisasi. Sidebar tidak boleh membuat tautan tampak tersedia jika role tidak memiliki izin.

## 5. Kebutuhan Fungsional — Sidebar

### 5.1 Struktur informasi yang diminta

Navigasi Petani menyediakan Dashboard, Kebun, Pohon, Aktivitas/Perawatan, dan Panen. Setiap halaman lintas kebun menjaga konteks kebun asal, sedangkan Dashboard Kebun dan daftar Pohon dari konteks kebun menyaring data ke kebun aktif.

| Menu Petani | Isi/tujuan |
|---|---|
| **Dashboard** | Ringkasan agregat Petani dan kartu kebun; tanpa cuaca global. |
| **Kebun** | **Dashboard Kebun** untuk kebun aktif dan daftar kartu kebun. |
| **Pohon** | **Dashboard Pohon** seluruh pohon dalam scope Petani dan daftar kartu pohon. |
| **Aktivitas/Perawatan** | Catatan pemupukan, penyemprotan, pembungaan, dan perkembangan buah. |
| **Panen** | Sesi/catatan panen dan laporan dalam scope Petani. |

Menu administrasi dan master data tidak ditentukan pada revisi UI Petani ini. Jangan menyalin menu Super Admin ke navigasi Petani.

### 5.2 Perilaku grup

- Nama grup adalah kontrol expand/collapse, bukan navigasi ke halaman.
- Setiap grup memiliki tombol/semantik accordion yang dapat digunakan mouse, keyboard, dan pembaca layar.
- Status terbuka/tertutup terlihat melalui ikon dan `aria-expanded`; klik judul grup hanya mengubah keadaan grup.
- Item anak memiliki state aktif yang jelas dan satu-satunya yang mengubah route.
- Saat halaman anak aktif dibuka, grup induk terbuka agar lokasi halaman mudah ditemukan. Jika pengguna menutup grup aktif, penanda halaman aktif tetap terlihat pada grup.
- Tidak boleh ada item yang sama berulang dengan label berbeda untuk menuju tujuan identik, kecuali filter/jenisnya memang berbeda dan dijelaskan.
- Grup tanpa item yang boleh dilihat oleh role saat ini disembunyikan.
- Sidebar desktop dapat diciutkan sebagai pola yang berbeda dari expand/collapse grup. Pada mobile, sidebar berubah menjadi drawer; pilihannya menutup drawer setelah navigasi berhasil.
- Sidebar adalah panel tetap pada sumbu horizontal: tidak boleh bergeser kanan-kiri, di-drag, atau memiliki scroll horizontal pada ukuran layar mana pun. Pada layar sempit gunakan drawer responsif tanpa menggeser viewport global.

### 5.3 Hubungan navigasi dan fitur di dalam kebun

Semua tujuan berikut berada dalam konteks kebun aktif dan hanya menampilkan data yang diizinkan bagi akun Petani:

- **Ringkasan & Cuaca** dan **Info Kebun** berada pada Dashboard Kebun.
- **Pohon → Detail Pohon → Pengukuran & riwayat / QR**. QR tersedia dari detail pohon dan lembar QR massal per kebun tersedia pada Dashboard Kebun Petani.
- **Aktivitas/Perawatan** adalah satu tujuan Petani untuk Penyiraman, Pemupukan, dan Pruning; pilihan per pohon/per kebun tersedia pada form. Penyemprotan, Pembungaan, dan Perkembangan buah yang sudah ada tetap dapat diakses.
- **Panen** memuat Sesi & catatan panen dan Laporan; hasil tetap berkaitan dengan sesi, pohon, dan kebun.

Semua aksi **Tambah/Buat** diletakkan pada konten tujuan terkait, tidak di navbar/topbar global. Jenis catatan atau bagian laporan merupakan pilihan di dalam konteks modul, bukan menu global tambahan.

## 6. Kebutuhan Fungsional — Dashboard

### 6.1 Dashboard Petani

Dashboard Petani mengutamakan ringkasan usaha tani dan akses ke kebun. Hilangkan sapaan personal seperti “Halo, Pemilik”; gunakan ruang utama untuk angka ringkasan dan kartu kebun.

- Ringkasan menampilkan **Jumlah kebun**, **Luas total area kebun**, **Jumlah pohon**, **Panen**, dan **Revenue** dalam scope Petani.
- Panen memiliki pilihan tampilan **kg** atau **butir**. Keduanya merupakan jumlah yang dicatat terpisah dan tidak dikonversi satu sama lain.
- Revenue diformat Rupiah. Jika nilai revenue belum tersedia dari sumber data, tampilkan **Belum tersedia**, bukan Rp0 atau nilai perkiraan.
- Daftar kebun menggunakan kartu dan menampilkan nama kebun, konteks Desa/Blok bila tersedia, serta status kelengkapan lokasi. Jangan tampilkan kode/nomor kebun, luas, atau populasi pohon pada kartu.
- Halaman administrasi Desa dan Blok menampilkan daftar operasional yang sudah digunakan kebun saja. Pencarian wilayah nasional untuk pilihan Petani tetap tersedia terpisah dari daftar utama Admin.
- Kebun yang belum lengkap tetap tampil dan memberi akses ke **Lengkapi data**. Beri affordance fokus keyboard dan nama aksesibel. Kebijakan akses fungsi operasional sebelum lokasi lengkap belum diputuskan.
- Aksi **Daftarkan kebun** hanya meminta nama kebun; data lokasi/detail lain dikumpulkan pada **Lengkapi data**. Bila belum ada kebun, tampilkan empty state dengan CTA tersebut.
- **Lanjutkan kebun terakhir** menampilkan paling banyak satu kartu kebun yang terakhir dibuka, menggunakan format kartu kebun yang sama. Sembunyikan bagian ini jika belum ada riwayat.
- **Aktivitas terbaru** menampilkan beberapa catatan terbaru lintas kebun dengan tanggal, jenis aktivitas, dan nama kebun asal. Tautan membuka aktivitas pada konteks kebun yang benar.
- **Perlu dilengkapi** hanya tampil jika ada data kebun/pohon yang diketahui belum lengkap dan tersedia tindakan lanjut. Beri penanda perhatian yang mudah terlihat berupa ikon peringatan, label **Perlu tindakan**, dan jumlah item yang perlu dilengkapi bila tersedia. Gunakan warna aksen peringatan dengan kontras cukup serta teks/ikon agar status tidak bergantung pada warna saja. Jangan membuat pengingat dari kegagalan API atau menampilkan alarm generik.
- Dashboard Petani global tidak menampilkan panel cuaca. Cuaca hanya muncul setelah kebun dipilih.
- Urutkan isi berdasarkan keputusan pengguna: ringkasan singkat, tindakan yang perlu diprioritaskan, lalu akses ke pekerjaan rutin dan histori. Jangan membuat semua panel sama menonjol atau memaksa pengguna menelusuri dashboard panjang untuk menemukan aksi utama.
- Setiap peringatan kelengkapan atau kondisi pohon harus menyebut objek dan alasan yang dapat dipahami, serta menyediakan tautan langsung ke detail/form yang menyelesaikannya. Jangan menjadikan kartu metrik sebagai peringatan tanpa tindakan.

Kebun langsung dibuat dari Nama Kebun saja dan tidak berstatus Draft. Petani melengkapi hierarki Provinsi → Kabupaten/Kota → Kecamatan → Desa kanonik → Blok serta luas m² melalui **Lengkapi data**. Patokan/deskripsi opsional. Dashboard menandai kebun **Lokasi belum lengkap**. Izin operasi sebelum lokasi lengkap belum ditentukan. Pengelompokan kebun menggunakan relasi ID Blok yang mengacu ke Desa tersebut.

### 6.2 Dashboard Kebun

Saat Petani memilih kebun, buka dashboard yang seluruh data dan tindakan utamanya dibatasi ke kebun itu.

Ringkasan memakai format kartu yang sama dengan Dashboard Petani, dengan nilai dibatasi pada kebun aktif. **Jumlah kebun** pada dashboard konteks kebun berarti satu kebun aktif; beri label/konteks yang jelas agar tidak disalahartikan sebagai total kebun Petani.

Urutan konten:

1. **Ringkasan** dalam kartu: jumlah kebun aktif (1), luas kebun, jumlah pohon, panen, dan revenue. Panen dapat ditampilkan dalam kg atau butir; revenue mengikuti aturan **Belum tersedia** jika sumber belum ada.
2. **Identitas/konteks kebun**: nama kebun, desa, blok, dan status kelengkapan lokasi; sediakan cara kembali ke **Kebun** atau mengganti kebun. Jangan tampilkan nomor/kode kebun.
3. **Ringkasan & Cuaca**: cuaca untuk kebun yang sedang dibuka, waktu pembaruan dan sumber jika tersedia; sertakan keadaan loading, tidak tersedia, dan gagal dengan retry.
4. **Info Kebun**: luas m², patokan/deskripsi, serta informasi kebun yang sudah tersedia. Data yang belum diisi dilabeli jelas dan dapat dilengkapi dari sini.
5. **Pohon**: jumlah pohon serta ringkasan status; tautkan ke Dashboard Pohon dalam scope kebun ini.
6. **Catatan Kebun**: aktivitas terbaru dan aksi **Tambah catatan**.
7. **Panen**: ringkasan periode yang jelas, catatan terbaru, dan akses ke sesi/laporan panen kebun.

Dashboard Kebun adalah pusat kerja untuk satu kebun. Setelah identitas kebun dan ringkasan, tampilkan shortcut jelas menuju **Pohon**, **Aktivitas/Perawatan**, dan **Panen** dengan konteks kebun aktif. Tampilkan tindakan yang perlu diselesaikan sebelum histori sekunder, tetapi jangan mengulang angka yang sudah terlihat pada kartu ringkasan.

- Pada daftar pohon kebun, tandai pohon yang kelengkapan datanya perlu tindakan dengan ikon dan label **Data tanam belum lengkap**. Tautan membuka detail pohon pada bagian pelengkapan yang sesuai.
- Panel aktivitas dan panen hanya menampilkan entri terbaru secukupnya dan menautkan ke daftar/detail lengkap; jangan memuat seluruh histori pada Dashboard Kebun.
- Letakkan tindakan **Lengkapi data** dekat informasi yang belum lengkap. Hindari pesan generik tanpa menyebut objek dan langkah berikutnya.

Jangan memilih cuaca berdasarkan kebun lain atau lokasi global. Jika Petani berpindah kebun, semua ringkasan, daftar, filter, dan form mengikuti kebun baru serta memperbarui label konteks.

### 6.3 Pohon, aktivitas, dan panen dalam konteks kebun

- Daftar **Pohon** hanya memuat pohon yang terhubung dengan kebun aktif pada halaman. Konteks kebun tetap terlihat pada daftar dan detail pohon.
- **Detail Pohon** memuat identitas, status, varietas, data tanam, pengukuran dan riwayat, serta akses QR sesuai permission.
- Pengukuran dicatat dari konteks detail pohon; pengukuran baru menambah histori, bukan menimpa nilai sebelumnya.
- **Catatan Kebun** memuat histori perawatan kebun, termasuk penyiraman, pemupukan, dan pruning. Catatan perawatan dapat ditujukan **per pohon** atau **per kebun**; konteks sasaran harus terlihat pada daftar dan detail. Penyemprotan, Pembungaan, dan Perkembangan Buah yang telah tersedia tetap dapat diakses.
- Seluruh jenis aktivitas/perawatan yang tersedia ditemukan melalui satu tujuan **Aktivitas/Perawatan**: penyiraman, pemupukan, penyemprotan, pruning, pembungaan, dan perkembangan buah. Jangan menampilkan jenis yang tidak didukung API/permission seolah-olah dapat disimpan.
- Alur pencatatan dimulai dari jenis aktivitas, dilanjutkan sasaran **Per pohon/Per kebun** bila didukung jenis dan API, lalu kebun/pohon bila diperlukan, kemudian rincian spesifik. Dari Dashboard Kebun, kebun aktif terpilih otomatis.
- Form hanya menampilkan field relevan bagi jenis aktivitas. Produk pertanian dipilih dari dalam form Pemupukan/Penyemprotan, bukan melalui menu master Petani.
- Bila validasi gagal, tampilkan pesan dekat field terkait, pertahankan input, dan arahkan fokus ke kesalahan pertama. Setelah berhasil, beri konfirmasi singkat dan akses ke catatan baru.
- Histori catatan menampilkan jenis, tanggal, kebun/pohon terkait, pencatat, status simpan/sinkron, serta foto bila tersedia.
- **Panen** berisi sesi dan catatan panen per pohon; **Laporan** berada di dalam Panen, mengikuti kebun dan periode terpilih. Ekspor hanya tersedia bila permission mengizinkan.
- QR tersedia dari Detail Pohon. Dari Dashboard Kebun, Petani juga dapat mencetak lembar QR untuk seluruh pohon di kebun tersebut; fitur ini tidak membuka pusat QR global dan tidak mengubah panel admin.

### 6.4 Dashboard Pohon Petani

- Dashboard Pohon mencakup seluruh pohon yang dapat dikelola Petani dalam scope akun, bukan hanya satu pohon atau satu kebun.
- Tampilkan ringkasan **Jumlah pohon**, **Pohon aktif**, **Perlu dipantau** (status Sakit + Dipantau), dan **Data tanam belum lengkap**. Hitungan harus mencerminkan seluruh scope Petani, bukan hanya halaman paginasi yang sedang dibuka.
- Sediakan bagian **Pohon perlu diperhatikan** yang mengutamakan pohon berstatus Sakit/Dipantau dan pohon dengan data tanam belum dilengkapi. Setiap item menunjukkan nama pohon bila tersedia, kebun asal, status/alasan, dan membuka detail pohon.
- Sediakan pencarian nama pohon serta filter kebun, varietas, status, dan data tanam belum lengkap. Filter tidak boleh mengubah ringkasan agregat seluruh scope.
- Tampilkan daftar pohon dalam kartu yang dapat dibuka.
- Setiap kartu pohon menampilkan nama pohon bila tersedia, nama kebun asal, varietas, status, serta umur/tanggal tanam hanya jika tersedia. Nama kebun selalu tampak agar Petani mengetahui lokasi pohon; ID hash internal tidak ditampilkan. Kode identifikasi ringkas dapat ditampilkan pada detail/label QR sesuai `ID_AND_TERRITORY_CODE_SPEC.md`.
- Tandai kartu dengan label **Data tanam belum lengkap** bila tanggal tanam dan umur tanam sama-sama tidak tersedia; jangan mengarang umur/tanggal.
- Terapkan penanda **Data tanam belum lengkap** yang sama pada kartu pohon dalam Dashboard Kebun, bukan hanya Dashboard Pohon. Penanda berupa teks dan ikon/aksen yang jelas, tidak mengandalkan warna saja, dan kartu membuka detail pohon untuk tindakan **Lengkapi data pohon**.
- Detail pohon menampilkan data identitas yang relatif tetap, pengukuran/riwayat, QR sesuai izin, serta riwayat aktivitas/panen yang berkaitan dengan pohon.
- Dari Dashboard Kebun, sediakan aksi **Cetak label QR** untuk mencetak lembar QR semua pohon dalam kebun terpilih. Gunakan template dan ukuran yang ditetapkan [`TREE_PRINTED_LABEL_SPEC.md`](../design/TREE_PRINTED_LABEL_SPEC.md): setiap kartu ID-1 landscape memuat QR di kiri dan blok kode dua baris di kanan, dengan awalan 1–3 huruf pada baris atas dan nomor urut 2 digit (`01–99`) pada baris bawah, sesuai contoh pengguna. Rancangan visual DRAFT meminta modul QR lebih tebal/padat untuk keterbacaan outdoor, tetapi bukan ukuran keseluruhan QR yang lebih besar; matriks, token, dan quiet zone tidak boleh diubah. Sebelum cetak, pengguna memilih kertas A3, A3+, A4, atau A5. Orientasi halaman awal otomatis dipilih untuk memuat label terbanyak tanpa mengubah skala kartu. Label saling berdempetan dengan gutter 0 mm; batas pertemuan kartu menggunakan satu garis potong tipis bersama. Preview menampilkan ukuran kertas, orientasi, kapasitas label per halaman, dan jumlah halaman. Preview mobile mempertahankan rasio dan susunan kartu yang sama, tanpa menumpuk atau memotong label. Batasi data berdasarkan akses Petani ke kebun tersebut; fitur Petani tetap memakai komposisi lembar yang sama dengan cetak Admin dan cetak satu pohon.
- Pemupukan dan panen adalah catatan historis yang berubah seiring waktu; jangan menyajikannya sebagai atribut statis pohon atau mencampur riwayat pohon lain.
- Dari konteks Dashboard Kebun, tautan Pohon membuka daftar yang difilter ke kebun aktif; dari navigasi Petani, Dashboard Pohon menampilkan semua pohon dalam scope Petani.

### 6.5 Tambah pohon

- Form awal hanya meminta **Kebun** dan **Varietas**, lalu Petani menyimpan pohon.
- Sistem membuat ID hash internal dan kode identifikasi tampilan pohon secara otomatis. Keduanya tidak diminta sebagai input; ID hash tidak ditampilkan sebagai kode.
- Data penanaman dan kelengkapan pohon dipindahkan ke tindakan **Lengkapi data pohon** di detail pohon agar form awal singkat dan mengurangi isian yang tidak selalu diperlukan.
- Runtime saat ini masih memvalidasi kode pohon. Saat migrasi ID, field/validasi legacy itu harus ditinjau agar form target tidak mensyaratkan kode tampilan; audit kedua form tetap diperlukan.

### 6.6 Sinkronisasi Petani

- Target produk memberikan permission `sync.access` kepada role `petani` untuk operasi bootstrap, push, dan pull data yang berada dalam scope akun/kebunnya.
- `sync.access` tidak memberikan akses ke log sinkronisasi global atau data kebun lain. Log administrasi tetap di luar UI Petani.
- Tampilkan status sinkronisasi personal secara ringkas sebagai status teks dan waktu sinkron terakhir bila tersedia. Beri aksi **Sinkronkan sekarang** hanya pada konteks yang memang menjalankan sinkronisasi.
- Status gagal atau konflik menjelaskan tindakan berikutnya tanpa menghilangkan data lokal.
- Matriks runtime yang tersedia belum menunjukkan `sync.access` untuk Petani; pemberian permission pada backend harus diterapkan dan diverifikasi sebelum UI mengklaim sinkronisasi berhasil.

### 6.7 Aktivitas/Perawatan Petani

- `/activities` menjadi ruang kerja terpadu untuk **Penyiraman**, **Pemupukan**, dan **Pruning**; halaman tidak boleh hanya menampilkan Pemupukan.
- Jenis perawatan dipilih melalui tab/segmen yang jelas. Form menampilkan rincian yang sesuai jenis: metode dan volume opsional untuk penyiraman; metode, produk, serta dosis untuk pemupukan; jenis pruning dan catatan untuk pruning.
- Sebelum mengisi rincian, Petani memilih sasaran **Per pohon** atau **Per kebun**. Sasaran pohon mengharuskan pemilihan kebun dan satu pohon dari kebun tersebut. Sasaran kebun menyimpan satu catatan kebun dan tidak membuat catatan duplikat untuk semua pohon.
- Histori mencantumkan jenis perawatan, tanggal, sasaran beserta identitas pohon bila berlaku, kebun, petugas, rincian, dan catatan. Catatan per pohon juga tersedia pada histori pohon.
- Filter dikelompokkan sebagai panel **Filter riwayat**: kebun, sasaran (pohon/kebun), rentang tanggal, serta pencarian nama pohon atau nama kebun. Jenis perawatan ditentukan oleh tab aktif. Sediakan reset filter, urutan tanggal terbaru, empty/error state, dan pagination.
- Filter, pilihan sasaran, dan daftar aktivitas harus mengikuti izin serta scope kebun akun Petani. Validasi kecocokan pohon dan kebun dilakukan di backend.
- Jenis penyiraman dan pruning menambah entitas API baru secara aditif. Catatan pemupukan per kebun disimpan sebagai satu aktivitas dengan item produk; endpoint lama untuk aplikasi yang sudah menggunakan catatan per pohon tetap tersedia.
- Data aktivitas perawatan Web baru belum masuk kontrak sinkronisasi offline Mobile pada perubahan ini.

## 7. Kebutuhan Nonfungsional

- Sidebar dapat digunakan dengan keyboard, screen reader, mouse, dan sentuhan pada lebar desktop/tablet.
- Label grup dan item harus dapat dibedakan secara visual dan semantik.
- Layout dashboard dapat dibaca pada desktop, tablet, dan layar kecil tanpa scroll horizontal.
- Kontras, tipografi, dark mode, fokus keyboard, dan target sentuh mengikuti [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](../design/WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md) serta design system produk.
- Perubahan label/menu tidak boleh memutus direct link ke halaman yang sudah tersedia tanpa keputusan migrasi route.

## 8. Kriteria Penerimaan

- [ ] Dashboard Petani menampilkan jumlah kebun, luas total, jumlah pohon, panen (kg/butir), dan revenue; data dibatasi scope akun.
- [ ] Revenue yang belum memiliki data sumber ditampilkan sebagai **Belum tersedia**, bukan Rp0.
- [ ] Dashboard Petani dan area Kebun menggunakan format kartu yang konsisten; kartu mempertahankan informasi yang sudah ada kecuali nomor, luas, dan populasi pohon, serta seluruh kartu dapat dibuka tanpa tombol terpisah.
- [ ] Dashboard menampilkan maksimal satu kebun terakhir, aktivitas terbaru yang menyebut kebun asal, dan pengingat hanya untuk data belum lengkap yang terverifikasi serta dapat dilengkapi.
- [ ] Bagian Perlu dilengkapi terlihat melalui ikon, label, dan jumlah item bila tersedia; indikator terbaca tanpa warna dan membuka tindakan perbaikan yang sesuai.
- [ ] Setelah memilih kebun, Petani masuk ke Dashboard Kebun dengan identitas kebun yang selalu terlihat.
- [ ] Dashboard Kebun menjadi pusat tindakan untuk kebun aktif, dengan akses langsung ke Pohon, Aktivitas/Perawatan, dan Panen yang mempertahankan konteks kebun.
- [ ] Kelengkapan pohon ditandai dengan alasan dan tindakan langsung menuju detail/form yang relevan; status tidak hanya dibedakan dengan warna.
- [ ] Aktivitas/Perawatan memiliki satu pintu masuk dan form bertahap: pilih jenis, pilih sasaran/konteks yang didukung, lalu isi field relevan saja.
- [ ] Aktivitas yang dibuka dari Dashboard Kebun otomatis memakai kebun aktif; daftar aktivitas menyebut kebun/pohon sasaran dengan jelas.
- [ ] Validasi form menjelaskan kesalahan dekat field terkait dan tidak menghapus input yang sudah diisi.
- [ ] Kebun dibuat dengan Nama Kebun saja, langsung tampil tanpa status Draft, serta menampilkan **Lokasi belum lengkap** sampai data administratif, Blok, dan luas m² dilengkapi.
- [ ] Relasi kelompok menggunakan ID Desa/Blok. Form pembuatan awal tidak meminta nama Desa; pilihan Desa saat pelengkapan menggunakan konteks administratif lengkap.
- [ ] Dashboard Kebun menggunakan kartu ringkasan dengan data kebun aktif dan memuat Cuaca, Info Kebun, Pohon, Catatan Kebun, serta Panen.
- [ ] Pilihan kg/butir berlaku pada ringkasan panen Dashboard Petani dan Dashboard Kebun; nilai tidak saling dikonversi.
- [ ] Dashboard Pohon memuat semua pohon dalam scope Petani dan setiap kartu menunjukkan kebun asal.
- [ ] Ringkasan Pohon menampilkan hitungan total, aktif, perlu dipantau, dan data tanam belum lengkap dari seluruh scope Petani, tidak bergantung pada halaman aktif.
- [ ] Bagian Pohon perlu diperhatikan serta filter data tanam belum lengkap mengarahkan Petani ke pohon yang benar dan tetap menunjukkan kebun asal.
- [ ] Form tambah pohon hanya meminta kebun dan varietas; ID hash pohon dibuat secara internal dan data penanaman dilengkapi kemudian.
- [ ] Data pohon, aktivitas, dan panen hanya berasal dari kebun aktif; pergantian kebun memperbarui seluruh konten dan filter.
- [ ] Detail Pohon memberi akses ke pengukuran/riwayat dan QR sesuai permission.
- [ ] Kartu pohon yang data tanamnya belum lengkap ditandai konsisten pada Dashboard Pohon dan Dashboard Kebun serta membuka detail pohon yang tepat.
- [ ] Petani dapat mencetak satu lembar label QR untuk pohon dalam kebun terpilih; pohon di luar scope kebun tidak ikut tercetak.
- [ ] Aktivitas/Perawatan Petani menyediakan Penyiraman, Pemupukan, dan Pruning, sasaran per pohon/per kebun, filter terkelompok, histori, dan pagination.
- [ ] Penyemprotan, Pembungaan, dan Perkembangan Buah yang sudah ada tetap dapat diakses dan tidak kehilangan histori.
- [ ] Produk dipilih dari form aktivitas; UI Petani tidak menampilkan halaman master produk.
- [ ] Panen mencakup sesi, catatan hasil, dan laporan/ekspor sesuai permission serta periode yang jelas.
- [ ] Status sinkronisasi personal terlihat; aksi sinkron hanya tersedia setelah `sync.access` efektif pada backend.
- [ ] Data gagal/tidak tersedia dibedakan dari nilai nol atau empty state.
- [ ] UI Petani tetap terbaca pada light/dark mode, zoom, keyboard, dan layar sempit.

## 9. Keputusan dan Ketergantungan yang Masih Terbuka

1. Provider, field cuaca, cakupan lokasi, dan waktu update mengikuti layanan yang tersedia; UI harus memiliki fallback.
2. Periode default laporan panen mengikuti kontrak API atau keputusan produk.
3. `sync.access` untuk role Petani adalah target produk; backend runtime saat ini perlu diselaraskan sebelum UI mengklaim fitur sinkron aktif.
4. Route dan payload yang diperlukan untuk Dashboard Kebun harus diperiksa saat implementasi; dokumen ini tidak menganggap endpoint baru sudah tersedia.
5. Spesifikasi UI Super Admin ditunda ke revisi/dokumen terpisah dan tidak diubah oleh persyaratan Petani di sini. Penghapusan field kode pohon legacy memerlukan pemeriksaan implementasi kedua form.

## 10. Cakupan tahap berikutnya

Penyusunan UI Super Admin, termasuk sidebar, dashboard, master data, pengguna, audit, dan pengelolaan QR massal, ditunda. Revisi ini tidak mengubah atau menyetujui perubahan pada antarmuka admin.
