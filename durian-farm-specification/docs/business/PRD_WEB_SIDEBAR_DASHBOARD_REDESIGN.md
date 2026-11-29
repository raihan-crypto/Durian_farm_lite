# PRD Redesign Web — Sidebar dan Dashboard Durian Farm

- **Status**: `DRAFT` — revisi UI Petani disetujui sebagai target dokumentasi; implementasi belum diverifikasi.
- **Versi**: 0.2
- **Tanggal**: 2026-11-27
- **Cakupan**: informasi arsitektur sidebar web dan dashboard terautentikasi.
- **PRD induk**: [`PRD_SISTEM_DURIAN_FARM.md`](./PRD_SISTEM_DURIAN_FARM.md)
- **PRD domain terkait**: [`PRD_KEBUN_DAN_WILAYAH.md`](./PRD_KEBUN_DAN_WILAYAH.md)
- **Design Spec**: [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](../design/WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md)

> Cakupan revisi ini hanya UI web role `petani`. UI `super_admin` tidak diubah dan akan dibahas pada tahap berikutnya. Dokumen ini menetapkan target UX Petani; perubahan permission/backend seperti `sync.access` harus diselaraskan dan diverifikasi terpisah.

> **Revisi alur Petani:** Struktur dashboard kebun dan fitur di dalam kebun pada §5–§8 menjadi acuan terbaru untuk UI Petani. Ketentuan sidebar Super Admin pada versi lama dokumen ini berada di luar cakupan revisi sekarang.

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

Dashboard Petani adalah halaman pemilihan/ringkasan kebun. Setelah Petani membuka kebun, navigasi konteks kebun menampilkan fitur yang hanya berlaku pada kebun tersebut.

| Grup sidebar | Item navigasi |
|---|---|
| Tujuan | Isi |
|---|---|
| **Dashboard Petani** | Ringkasan kebun milik Petani dan akses ke **Kebun Saya**; tidak menampilkan cuaca. |
| **Kebun Saya** | Daftar dan pencarian kebun dalam cakupan akun. |
| **Dashboard Kebun** | Ringkasan dan cuaca, Info Kebun, Pohon, Catatan Kebun, Panen. Muncul setelah Petani memilih kebun. |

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
- **Pohon → Detail Pohon → Pengukuran & riwayat / QR**. QR dibuka dari detail pohon, bukan pusat QR massal.
- **Catatan Kebun** adalah satu tujuan; Pemupukan, Penyemprotan, Pembungaan, dan Perkembangan buah dipilih di dalamnya sebagai jenis catatan.
- **Panen** memuat Sesi & catatan panen dan Laporan; hasil tetap berkaitan dengan sesi, pohon, dan kebun.

Semua aksi **Tambah/Buat** diletakkan pada konten tujuan terkait, tidak di navbar/topbar global. Jenis catatan atau bagian laporan merupakan pilihan di dalam konteks modul, bukan menu global tambahan.

## 6. Kebutuhan Fungsional — Dashboard

### 6.1 Dashboard Petani

Dashboard global Petani membantu memilih kebun dan melanjutkan pekerjaan, bukan menampilkan metrik administrasi.

- Tampilkan salam singkat dan daftar/ringkasan **Kebun Saya** sesuai scope akun.
- Setiap kartu kebun menampilkan nama, desa/blok, nomor kebun, luas m² bila tersedia, dan jumlah pohon bila tersedia.
- Sediakan satu aksi utama **Buka kebun** pada setiap kebun. Aksi **Daftarkan kebun** hanya tampil jika Petani belum memiliki kebun atau memang diizinkan menambah kebun.
- Dashboard Petani global tidak menampilkan panel cuaca. Cuaca hanya muncul setelah kebun dipilih.
- Ringkasan panen atau aktivitas global bersifat sekunder; jangan menduplikasi informasi yang sudah tampil pada Dashboard Kebun.

### 6.2 Dashboard Kebun

Saat Petani memilih kebun, buka dashboard yang seluruh data dan tindakan utamanya dibatasi ke kebun itu.

Urutan konten:

1. **Identitas/konteks kebun**: nama kebun, nomor kebun, desa, dan blok; sediakan cara kembali ke **Kebun Saya** atau mengganti kebun.
2. **Ringkasan & Cuaca**: cuaca untuk kebun yang sedang dibuka, waktu pembaruan dan sumber jika tersedia; sertakan keadaan loading, tidak tersedia, dan gagal dengan retry.
3. **Info Kebun**: luas m², patokan/deskripsi, serta informasi kebun yang sudah tersedia. Data yang belum diisi dilabeli jelas dan dapat dilengkapi dari sini.
4. **Pohon**: jumlah pohon serta ringkasan status; tautkan ke daftar pohon kebun ini.
5. **Catatan Kebun**: aktivitas terbaru dan aksi **Tambah catatan**.
6. **Panen**: ringkasan periode yang jelas, catatan terbaru, dan akses ke sesi/laporan panen kebun.

Jangan memilih cuaca berdasarkan kebun lain atau lokasi global. Jika Petani berpindah kebun, semua ringkasan, daftar, filter, dan form mengikuti kebun baru serta memperbarui label konteks.

### 6.3 Pohon, aktivitas, dan panen dalam konteks kebun

- Daftar **Pohon** hanya memuat pohon yang terhubung dengan kebun aktif pada halaman. Konteks kebun tetap terlihat pada daftar dan detail pohon.
- **Detail Pohon** memuat identitas, status, varietas, data tanam, pengukuran dan riwayat, serta akses QR sesuai permission.
- Pengukuran dicatat dari konteks detail pohon; pengukuran baru menambah histori, bukan menimpa nilai sebelumnya.
- **Catatan Kebun** menyatukan Pemupukan, Penyemprotan, Pembungaan, dan Perkembangan Buah. Petani memilih jenis catatan terlebih dahulu; sistem menampilkan field yang relevan untuk jenis tersebut.
- Form aktivitas mempertahankan konteks kebun dan pohon jika aktivitas terkait pohon. Produk pertanian dipilih dari dalam form Pemupukan/Penyemprotan, bukan melalui menu master Petani.
- Histori catatan menampilkan jenis, tanggal, kebun/pohon terkait, pencatat, status simpan/sinkron, serta foto bila tersedia.
- **Panen** berisi sesi dan catatan panen per pohon; **Laporan** berada di dalam Panen, mengikuti kebun dan periode terpilih. Ekspor hanya tersedia bila permission mengizinkan.
- QR diakses dari detail pohon. Pusat QR massal bukan bagian dari UI Petani pada revisi ini.

### 6.4 Sinkronisasi Petani

- Target produk memberikan permission `sync.access` kepada role `petani` untuk operasi bootstrap, push, dan pull data yang berada dalam scope akun/kebunnya.
- `sync.access` tidak memberikan akses ke log sinkronisasi global atau data kebun lain. Log administrasi tetap di luar UI Petani.
- Tampilkan status sinkronisasi personal secara ringkas sebagai status teks dan waktu sinkron terakhir bila tersedia. Beri aksi **Sinkronkan sekarang** hanya pada konteks yang memang menjalankan sinkronisasi.
- Status gagal atau konflik menjelaskan tindakan berikutnya tanpa menghilangkan data lokal.
- Matriks runtime yang tersedia belum menunjukkan `sync.access` untuk Petani; pemberian permission pada backend harus diterapkan dan diverifikasi sebelum UI mengklaim sinkronisasi berhasil.

## 7. Kebutuhan Nonfungsional

- Sidebar dapat digunakan dengan keyboard, screen reader, mouse, dan sentuhan pada lebar desktop/tablet.
- Label grup dan item harus dapat dibedakan secara visual dan semantik.
- Layout dashboard dapat dibaca pada desktop, tablet, dan layar kecil tanpa scroll horizontal.
- Kontras, tipografi, dark mode, fokus keyboard, dan target sentuh mengikuti [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](../design/WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md) serta design system produk.
- Perubahan label/menu tidak boleh memutus direct link ke halaman yang sudah tersedia tanpa keputusan migrasi route.

## 8. Kriteria Penerimaan

- [ ] Dashboard Petani global menampilkan Kebun Saya dan tidak menampilkan cuaca.
- [ ] Setelah memilih kebun, Petani masuk ke Dashboard Kebun dengan identitas kebun yang selalu terlihat.
- [ ] Dashboard Kebun memuat Ringkasan & Cuaca, Info Kebun, Pohon, Catatan Kebun, dan Panen dalam urutan yang jelas.
- [ ] Data pohon, aktivitas, dan panen hanya berasal dari kebun aktif; pergantian kebun memperbarui seluruh konten dan filter.
- [ ] Detail Pohon memberi akses ke pengukuran/riwayat dan QR sesuai permission.
- [ ] Catatan Kebun menyediakan pilihan Pemupukan, Penyemprotan, Pembungaan, dan Perkembangan Buah dengan form yang sesuai jenisnya.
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
5. Spesifikasi UI Super Admin ditunda ke revisi/dokumen terpisah dan tidak diubah oleh persyaratan Petani di sini.

## 10. Cakupan tahap berikutnya

Penyusunan UI Super Admin, termasuk sidebar, dashboard, master data, pengguna, audit, dan pengelolaan QR massal, ditunda. Revisi ini tidak mengubah atau menyetujui perubahan pada antarmuka admin.
