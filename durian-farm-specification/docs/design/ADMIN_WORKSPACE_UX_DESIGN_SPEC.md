# Design Spec — Workspace Admin Durian Farm

- **Status**: `DRAFT` — target UX/UI, belum diterapkan atau diverifikasi terhadap seluruh runtime
- **Versi**: 1.0
- **Tanggal**: 2026-12-11
- **Platform**: Web desktop, tablet, dan mobile web
- **PRD**: [`PRD_ADMIN_WORKSPACE_UX_REDESIGN.md`](../business/PRD_ADMIN_WORKSPACE_UX_REDESIGN.md)
- **Rujukan**: [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md), [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](./WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md), [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md), [`DESIGN_SPEC.md`](./DESIGN_SPEC.md)

> Dokumen ini mengatur presentasi dan interaksi workspace Admin. Verifikasi dahulu bahwa role yang disebut `super_admin`, route, izin, data, serta komponen memang tersedia di runtime. Status DRAFT tidak menyatakan implementasi telah berubah.

## 1. Sasaran Pengalaman

Workspace Admin harus terasa tenang, terarah, dan efisien. Admin dapat menemukan tujuan, memindai data, serta mengambil tindakan tanpa menghadapi semua menu, metrik, filter, dan detail sekaligus.

### Prinsip

1. **Satu fokus per layar.** Judul, konteks singkat, dan tindakan primer mudah dikenali.
2. **Detail sesuai kebutuhan.** Informasi sekunder muncul ketika Admin membuka panel, filter, tab, atau detail terkait.
3. **Navigasi berorientasi tugas.** Kelompokkan tujuan yang memang ada menurut pekerjaan Admin.
4. **Kontrol secukupnya.** Search tetap mudah dijangkau; filter lanjutan dibuka saat diperlukan.
5. **Informasi dapat dipercaya.** Jangan menciptakan metrik, status, badge, atau notifikasi tanpa sumber data yang terdefinisi.
6. **Akses tetap utuh.** Setiap tindakan mengikuti permission dan scope server.
7. **Tenang dan terbaca.** Hirarki tipografi, jarak, dan warna membantu membaca; ornamen tidak bersaing dengan data.

## 2. Arsitektur Workspace

### 2.1 Navigasi utama

Gunakan kelompok tugas yang sudah ada di produk sebagai dasar, lalu cocokkan dengan route aktual. Susunan konseptual yang dapat dipakai:

| Kelompok | Contoh tujuan dari katalog fitur |
|---|---|
| **Ringkasan** | Dashboard Admin |
| **Wilayah & Kebun** | Desa, Blok, Kebun, Kepemilikan, Penugasan |
| **Pohon & Varietas** | Pohon, Varietas, Pengukuran, QR |
| **Aktivitas & Panen** | Produk/aktivitas yang tersedia, sesi dan hasil panen, laporan |
| **Pengguna & Sistem** | Organisasi, Pengguna, Role/Permission, Audit, Sinkronisasi, Trash Bin |

Ini adalah pengelompokan navigasi, bukan instruksi membuat route baru. Tampilkan hanya item yang benar-benar tersedia dan dapat diakses. Jika tidak ada item berizin dalam suatu grup, sembunyikan grup itu.

### 2.2 Perilaku sidebar

- Label grup berfungsi sebagai kontrol buka/tutup yang aksesibel; item anak melakukan navigasi.
- Gunakan satu tujuan untuk satu route. Jangan menduplikasi menu yang membawa ke halaman sama.
- Item aktif dan grup induknya terlihat jelas tanpa memakai warna sebagai satu-satunya penanda.
- Desktop: sidebar stabil; mode diciutkan hanya jika sudah didukung sistem. Pada ukuran sempit gunakan drawer dengan tombol berlabel.
- Sesudah navigasi mobile, drawer menutup. Fokus keyboard dipindahkan secara logis ke konten halaman baru.
- Jangan membuat sidebar lebar atau dekoratif sampai mengurangi ruang kerja utama.

## 3. Dashboard Admin

### 3.1 Susunan konten

1. **Header halaman:** judul Dashboard dan konteks singkat sesuai akun/scope.
2. **Perlu perhatian:** tampilkan antrean yang memang membutuhkan tindakan Admin, seperti persetujuan atau data yang perlu ditinjau, hanya jika workflow dan sumber datanya terverifikasi.
3. **Ringkasan operasional:** tampilkan beberapa metrik inti yang membantu Admin memahami keadaan sistem. Target awal maksimal empat kartu ringkasan; gunakan jumlah lebih sedikit bila itu lebih jelas.
4. **Aktivitas terbaru:** tampilkan hanya jika datanya tersedia, bermanfaat untuk tindak lanjut, dan dibatasi scope/permission. Batasi jumlah dan berikan tautan ke daftar terkait.

### 3.2 Aturan dashboard

- Jangan menampilkan banyak kartu yang mengulang angka atau tidak membantu menentukan langkah berikutnya.
- Jangan menaruh seluruh chart, laporan, aktivitas, dan status sistem di dashboard utama. Arahkan ke halaman modul untuk analisis rinci.
- Metrik memiliki label, satuan, rentang waktu, dan sumber yang jelas bila diperlukan.
- Data yang tidak tersedia ditandai **Belum tersedia**; jangan menggantinya dengan nol atau estimasi.
- Loading/error pada satu panel tidak menghilangkan konten dashboard lain yang berhasil dimuat.
- Tampilkan CTA hanya jika tindakan tersedia dan diizinkan.

## 4. Pola Halaman Daftar

### 4.1 Struktur header dan kontrol

Urutan halaman:

1. Judul halaman dan deskripsi satu baris bila konteks diperlukan.
2. Satu tindakan primer yang paling sering dipakai dan diizinkan, bila halaman mendukung create.
3. Baris pencarian nama yang mudah ditemukan dan satu tombol **Filter**.
4. Chip filter aktif bila ada; tombol **Reset** berada di panel Filter.
5. Tabel data dengan kolom inti, pagination, dan aksi per baris sesuai permission.

Jangan menampilkan banyak select, filter status, filter wilayah, dan tombol reset terpisah sekaligus di area utama. Gunakan screenshot nyata sebagai bahan audit, lalu verifikasi halaman lain sebelum menyamaratakan pola.

### 4.2 Panel Filter

- Panel berisi filter yang relevan pada halaman itu saja; jangan menampilkan field yang tidak membantu mempersempit daftar.
- Tombol **Filter** dapat menunjukkan jumlah pilihan filter yang aktif.
- Desktop dapat memakai popover atau panel ringkas; mobile memakai drawer/bottom sheet yang menyediakan tombol **Terapkan** dan **Reset** dengan jelas.
- Jika filter diterapkan segera, berikan feedback yang terlihat dan hindari tombol Terapkan yang tidak diperlukan.
- Filter yang aktif ditampilkan sebagai chip yang dapat dihapus individual. Reset filter tidak menghapus pencarian kecuali aksinya secara eksplisit menyebut **Reset semua**.
- Search/filter mengembalikan pagination ke halaman awal dan mempertahankan pilihan ketika detail dibuka lalu pengguna kembali, jika pola routing saat ini mendukungnya.
- Loading, tidak ada hasil, error, dan hasil kosong awal memiliki pesan berbeda.

### 4.3 Filter wilayah

- Gunakan [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md) sebagai aturan khusus untuk Desa, Blok, dan Kebun.
- Opsi wilayah filter operasional hanya menampilkan wilayah yang benar-benar terpakai dan berada dalam scope Admin. Jangan mengirim semua Provinsi/Desa di katalog nasional ke filter operasional.
- Pilihan berjenjang dan saling bergantung; saat parent berubah, nilai anak yang tidak valid dihapus.
- Data opsi dicari/dimuat dari server sesuai parent dan status pemakaian; jangan mengandalkan potongan data awal yang jumlahnya tetap.
- Status filter, bila ada, merupakan filter domain yang terpisah dari definisi wilayah terpakai. Status tidak mengaktifkan wilayah yang belum memiliki data operasional.
- Katalog nasional tetap tersedia pada alur pemilihan wilayah yang memang memerlukannya; pembatasan ini khusus daftar operasional Admin.

## 5. Tabel, Detail, dan Form

### Tabel

- Prioritaskan kolom yang membantu membedakan record dan membuat keputusan. Detail sekunder dapat berada di halaman detail.
- Aksi baris tidak mendominasi isi tabel; gunakan menu aksi sekunder bila ada beberapa tindakan.
- Hindari kolom teknis, ID hash, atau kode tampilan yang tidak menjadi bagian keputusan pengguna.
- Pada layar sempit, susun menjadi kartu ringkas atau gunakan pola responsif yang sudah ada; jangan memaksa seluruh tabel menjadi scroll horizontal tanpa kebutuhan.

### Detail

- Tampilkan nama entitas, status yang bermakna, parent/konteks, lalu informasi inti.
- Informasi terkait dapat dikelompokkan dalam bagian atau tab bila kontennya cukup besar; jangan membuat tab untuk sedikit informasi.
- Tombol **Edit** terpisah dari area buka detail. Aksi hapus/arsip ada di menu sekunder dan tetap tunduk pada aturan serta dependency guard.
- Gunakan label status dan konteks teks; jangan hanya mengandalkan warna.

### Form

- Kelompokkan field menurut tugas, bukan menurut struktur database.
- Tampilkan field yang dibutuhkan untuk menyelesaikan tugas saat ini. Field opsional/lanjutan tidak mengambil fokus utama.
- Label selalu terlihat; error ditempatkan dekat field, dan isian dipertahankan jika validasi/server gagal.
- Beri konfirmasi untuk aksi yang berakibat penting sesuai kebijakan, bukan untuk setiap penyimpanan biasa.

## 6. Arah Visual

- Gunakan design token, komponen, dan tipografi yang sudah ada sebelum membuat palet atau sistem visual baru.
- Pertahankan latar dan permukaan yang tenang dengan pemisahan section melalui jarak, garis halus, dan hirarki teks.
- Gunakan warna aksen untuk tindakan primer, status, dan perhatian yang benar-benar perlu; jangan memberi warna kuat pada semua kartu dan menu.
- Hindari gradien dekoratif, glassmorphism, ikon/emblem berlebihan, ilustrasi generik, animasi tanpa tujuan, dan kartu untuk setiap kelompok informasi.
- Beri ruang antarbagian yang cukup, tetapi jaga kepadatan data tabel agar Admin tetap dapat membandingkan record.
- Pastikan kontras teks, kontrol, border, fokus keyboard, dan status terbaca pada light dan dark mode.

## 7. Responsif, Aksesibilitas, dan State

- Desktop mendukung sidebar dan tabel dengan lebar konten yang nyaman; dashboard tidak membentang penuh bila hal itu membuat teks sulit dipindai.
- Tablet menjaga hirarki utama dan menyediakan ruang bagi filter panel.
- Mobile web memakai satu kolom, drawer navigasi, panel filter yang mudah ditutup, serta target sentuh memadai.
- Semua fungsi utama dapat digunakan dengan keyboard; fokus terlihat dan urutannya logis.
- Komponen interaktif memiliki label aksesibel; status, error, dan hasil perubahan diumumkan secara tepat kepada pembaca layar.
- Hormati ukuran teks besar dan jangan memotong label/tombol.
- Setiap halaman mendefinisikan loading, empty, no-results, error, success, permission-denied, dan state parsial sesuai fungsi aktual.

## 8. Alur Review dan Implementasi

1. Audit route, menu, permission, komponen, dan screenshot UI Admin yang benar-benar berjalan.
2. Buat inventaris layar dan kelompokkan masalah berdasarkan dampak pada tugas Admin.
3. Cocokkan rancangan dengan PRD/runtime; tandai data atau state yang belum tersedia.
4. Tinjau arah visual dengan walkthrough tugas pada Dashboard, satu daftar operasional, dan satu form/detail.
5. Implementasikan bertahap setelah target UX diterima; pertahankan fungsi dan scope akses.
6. Verifikasi layout, keyboard, pembaca layar, state data, dan responsivitas. Laporkan hanya pemeriksaan yang benar-benar dilakukan.

Masukan dari `modern-web-guidance-plugin` atau panduan visual lain dapat membantu review pola web, hierarki, responsivitas, dan aksesibilitas. Masukan tersebut tidak menggantikan PRD, validasi runtime, atau keputusan permission.

## 9. Kriteria Handoff

- [ ] Admin melihat navigasi berbasis tugas dan hanya item yang tersedia/diizinkan.
- [ ] Dashboard mempunyai fokus yang jelas, metrik terbatas dan tepercaya, serta tidak menjadi kumpulan panel tanpa prioritas.
- [ ] Pada halaman daftar, search dan satu tombol Filter menjadi kontrol utama; filter lanjutan tidak memenuhi area awal.
- [ ] Tabel, detail, form, dan aksi mengikuti pola visual yang sama.
- [ ] Filter wilayah hanya menawarkan data operasional terpakai sesuai scope Admin.
- [ ] UI tetap jelas pada desktop, tablet, dan mobile serta dapat digunakan dengan keyboard.
- [ ] Perubahan mempertahankan fungsi, data, API, permission, dan aturan bisnis kecuali dampak lain telah disetujui terpisah.
- [ ] Target dan kondisi runtime dibedakan; tidak ada klaim implementasi tanpa verifikasi.
