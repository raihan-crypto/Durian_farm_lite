# Design Spec — Workspace Admin Durian Farm

- **Status**: `DRAFT` — target UX/UI, belum diterapkan atau diverifikasi terhadap seluruh runtime
- **Versi**: 1.3
- **Tanggal**: 2026-12-15
- **Platform**: Web desktop, tablet, dan mobile web
- **PRD**: [`PRD_ADMIN_WORKSPACE_UX_REDESIGN.md`](../business/PRD_ADMIN_WORKSPACE_UX_REDESIGN.md)
- **Rujukan**: [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md), [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](./WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md), [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md), [`DESIGN_SPEC.md`](./DESIGN_SPEC.md)

> Dokumen ini mengatur presentasi dan interaksi workspace Admin. Verifikasi dahulu bahwa role yang disebut `super_admin`, route, izin, data, serta komponen memang tersedia di runtime. Status DRAFT tidak menyatakan implementasi telah berubah.

> **Revisi UX Admin 15 Desember 2026:** workspace menggunakan empat grup tugas yang konsisten dengan PRD. Dashboard memprioritaskan tindak lanjut terverifikasi; halaman detail mempertahankan konteks relasi dan tindakan yang diizinkan.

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

### 2.1 Susunan menu

Dashboard menjadi tautan langsung yang selalu terlihat. Menu lain ditempatkan pada empat grup tugas berikut:

| Urutan | Grup | Tujuan gabungan & cakupan |
|---|---|---|
| 1 | **Wilayah & Kebun** | **Wilayah** (tab Desa & Blok), **Kebun** |
| 2 | **Pohon & Perawatan** | **Pohon** (tab Daftar Pohon & Pengukuran Pohon), **Aktivitas** (tab Pemupukan, Penyiraman, Pemangkasan, Penyemprotan, Pembungaan, Perkembangan Buah), **Varietas**, **Produk Pertanian**, **Pusat QR** |
| 3 | **Panen** | **Panen** (tab Sesi & Hasil, Laporan & Ekspor, Musim Panen) |
| 4 | **Administrasi** | **Petani**, **Pengguna & Akses** (tab Penggunaan, Organisasi, Pengguna, Role & Permission), **Audit Log**, **Log Sinkronisasi**, **Pusat Data Terhapus** |

- Nama grup memakai istilah yang menjelaskan pekerjaan pengguna, bukan istilah teknis struktur aplikasi. Gunakan empat grup sesuai PRD dan jangan menambah grup kelima hanya untuk memisahkan master data.
- **Petani** ditempatkan di **Administrasi** sebagai pengelolaan profil/aktor. Tampilkan hanya jika route dan permission terkait tersedia.
- Susunan di atas mengelompokkan route yang sudah ada; bukan instruksi membuat route, fitur, atau permission baru.
- Cocokkan setiap tujuan dengan route dan permission aktual. Item yang tidak tersedia atau tidak diizinkan disembunyikan; grup tanpa item yang dapat diakses juga disembunyikan.
- Satu route muncul pada satu grup saja. Jangan membuat pintasan kedua ke tujuan yang sama.

### 2.2 Perilaku sidebar

- Label grup berfungsi sebagai kontrol buka/tutup yang aksesibel; item anak melakukan navigasi.
- **Dashboard** selalu menjadi tautan langsung di atas grup dan tidak disembunyikan di accordion.
- Maksimal satu grup menu terbuka pada satu waktu. Saat route di dalam grup dibuka, grup tersebut terbuka otomatis dan grup lain tertutup. Saat Dashboard aktif, semua grup tertutup secara default.
- Pengguna boleh menutup grup yang sedang dibuka; indikator halaman aktif pada judul grup tetap terlihat agar lokasinya tidak hilang.
- Sidebar tampil dengan label terbuka secara default. Mode ciut adalah pilihan pengguna, bukan keadaan awal.
- Gunakan satu tujuan untuk satu route. Jangan menduplikasi menu yang membawa ke halaman sama.
- Item aktif dan grup induknya terlihat jelas tanpa memakai warna sebagai satu-satunya penanda.
- Desktop: sidebar stabil; mode diciutkan hanya jika sudah didukung sistem. Pada ukuran sempit gunakan drawer dengan tombol berlabel.
- Jika sidebar diciutkan, ikon memiliki nama aksesibel dan tooltip yang menampilkan label tujuan.
- Sesudah navigasi mobile, drawer menutup. Fokus keyboard dipindahkan secara logis ke konten halaman baru.
- Jangan membuat sidebar lebar atau dekoratif sampai mengurangi ruang kerja utama.

## 3. Dashboard Admin

### 3.1 Susunan konten

1. **Header halaman:** judul Dashboard dan konteks singkat sesuai akun/scope.
2. **Perlu perhatian:** tampilkan antrean yang memang membutuhkan tindakan Admin, seperti persetujuan atau data yang perlu ditinjau, hanya jika workflow dan sumber datanya terverifikasi.
3. **Ringkasan operasional:** tampilkan beberapa metrik inti yang membantu Admin memahami keadaan sistem. Target awal maksimal empat kartu ringkasan; gunakan jumlah lebih sedikit bila itu lebih jelas.
4. **Aktivitas terbaru:** tampilkan hanya jika datanya tersedia, bermanfaat untuk tindak lanjut, dan dibatasi scope/permission. Batasi jumlah dan berikan tautan ke daftar terkait.

### 3.2 Prioritas dan tindakan

- Urutan baca: **konteks workspace → Perlu perhatian → ringkasan operasional → aktivitas terbaru**. Jika tidak ada item yang perlu perhatian, jangan sisakan panel kosong yang tampak seperti error; lanjutkan ke ringkasan dan shortcut tugas.
- Setiap item **Perlu perhatian** menyebut entitas dan alasan, menampilkan jumlah bila tersedia, serta membuka halaman/detail yang dapat menyelesaikannya. Antrean hanya boleh tampil bila workflow, status, sumber data, permission, dan aksi lanjut telah diverifikasi.
- Pilih maksimal empat metrik ringkasan berdasarkan tugas Admin dan data runtime yang tepercaya. Metrik tidak berfungsi sebagai dekorasi atau notifikasi.
- Shortcut dashboard hanya menuju route yang tersedia dan diizinkan. Jangan menambah tombol generik yang mengulang navigasi sidebar.
- Panel yang gagal dimuat menampilkan pesan dan opsi coba lagi pada panel itu; data valid di panel lain tetap terlihat.

### 3.3 Aturan dashboard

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
- Untuk daftar Desa (`/villages`), Kebun (`/gardens`), Produk (`/products`), dan Varietas (`/varieties`), tampilkan satu aksi baris **Selengkapnya** atau **Lihat selengkapnya**. Jangan tampilkan tombol Edit/Hapus langsung di daftar atau menu aksi baris.
- Baris yang membuka halaman detail tetap menyediakan aksi berlabel **Selengkapnya** agar affordance navigasinya jelas. Pertahankan pencarian, filter, pagination, dan state daftar ketika pengguna kembali dari detail bila routing mendukungnya.
- Aksi baris pada modul lain tidak otomatis berubah karena persyaratan ini; pertahankan pola runtime yang berlaku.
- Hindari kolom teknis, ID hash, atau kode tampilan yang tidak menjadi bagian keputusan pengguna.
- Pada layar sempit, susun menjadi kartu ringkas atau gunakan pola responsif yang sudah ada; jangan memaksa seluruh tabel menjadi scroll horizontal tanpa kebutuhan.

### Detail

- Tampilkan nama entitas, status yang bermakna, parent/konteks, lalu informasi inti.
- Informasi terkait dapat dikelompokkan dalam bagian atau tab bila kontennya cukup besar; jangan membuat tab untuk sedikit informasi.
- Pada detail Desa, Kebun, Produk, dan Varietas, tempatkan tindakan **Edit** dan **Hapus** yang memang didukung di halaman detail. Tampilkan hanya tindakan yang diizinkan oleh permission dan aturan dependency.
- Hapus menggunakan dialog konfirmasi dan perilaku penghapusan yang berlaku (termasuk soft delete/dependency guard); memindahkan tombol tidak mengubah permission atau aturan bisnis.
- Gunakan label status dan konteks teks; jangan hanya mengandalkan warna.
- Tampilkan konteks parent dan relasi utama secara konsisten, misalnya Desa pada detail Blok, Blok/Desa pada detail Kebun, serta Kebun/Varietas pada detail Pohon. Tautan relasi hanya aktif bila pengguna berhak membukanya.
- Jika Admin membuka detail dari daftar yang difilter, sediakan jalan kembali ke daftar dan pertahankan query/filter/paginasi ketika router mendukungnya.
- Kelompokkan informasi detail menjadi **Ringkasan**, **Relasi**, **Riwayat**, dan **Tindakan** hanya bila data tersedia; hindari membuat panel kosong untuk memenuhi template.
- Aksi berisiko menjelaskan nama entitas, konsekuensi yang diketahui, dan pilihan batal/lanjut. Aksi destruktif tidak ditempatkan bersebelahan tanpa jarak dan pembeda visual yang cukup.

### Pola ruang kerja Panen

- Halaman Panen gabungan menampilkan satu baris tab: **Sesi & Hasil Panen**, **Laporan & Ekspor**, dan **Musim Panen**.
- Render tab pada satu lokasi konsisten di halaman. Jangan menampilkan baris tab yang sama sekali lagi di dalam panel konten atau di header anak.
- Route/section aktif, judul, isi, dan aksi halaman tetap sinkron. Menghapus baris duplikat tidak menghapus tujuan navigasi atau mengubah URL.

### Form

- Kelompokkan field menurut tugas, bukan menurut struktur database.
- Tampilkan field yang dibutuhkan untuk menyelesaikan tugas saat ini. Field opsional/lanjutan tidak mengambil fokus utama.
- Label selalu terlihat; error ditempatkan dekat field, dan isian dipertahankan jika validasi/server gagal.
- Beri konfirmasi untuk aksi yang berakibat penting sesuai kebijakan, bukan untuk setiap penyimpanan biasa.
- Bagi form panjang menjadi beberapa kelompok menurut urutan keputusan Admin. Field lanjutan/opsional ditempatkan pada bagian sekunder dan tidak menghalangi penyimpanan data wajib.
- Pilihan parent-child mengikuti urutan relasi yang tersedia; saat parent berubah, pilihan child yang tidak lagi valid dibersihkan dan alasannya dijelaskan.
- Untuk operasi massal yang sudah tersedia, tampilkan jumlah dan cakupan record sebelum konfirmasi, lalu laporkan ringkasan berhasil/gagal. Jangan menambahkan operasi massal baru sebagai bagian redesign visual.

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

### Prioritas review tugas Admin

Gunakan walkthrough tugas nyata sebagai dasar review, dengan urutan:

1. **Cari dan tinjau record wilayah:** buka Desa, temukan Blok terkait, lanjut ke Kebun, lalu kembali ke daftar tanpa kehilangan konteks pencarian/filter.
2. **Kelola entitas master:** cari Produk/Varietas, buka Selengkapnya, periksa relasi/status, lalu jalankan Edit atau Hapus hanya jika tersedia dan diizinkan.
3. **Telusuri pohon sampai histori:** buka Pohon, kenali kebun asal, lihat pengukuran/aktivitas, dan pastikan QR dapat dibuka dari tempat yang sesuai.
4. **Catat dan tinjau panen:** buka sesi/hasil, kenali kebun dan pohon yang terkait, lalu tinjau laporan sesuai filter dan izin.
5. **Lakukan tugas administrasi sensitif:** periksa pengguna/akses, audit, sinkronisasi, atau data terhapus tanpa melewati konfirmasi dan permission.

Catat titik kebingungan, kontrol yang berulang, konteks yang hilang, dan error yang tidak memberi langkah lanjut. Jangan menentukan desain final hanya dari screenshot satu halaman; verifikasi pola di beberapa modul.

### Wajib: Modern Web dan penggunaan Ponytail

- Sebelum implementasi UI Admin, baca instruksi dan gunakan `modern-web-guidance-plugin` untuk audit UX kondisi berjalan, evaluasi hirarki/informasi dan pola interaksi, meninjau arah visual/responsif/aksesibilitas, serta mengevaluasi hasil implementasi.
- Periksa panduan dan kemampuan plugin Ponytail yang tersedia. Gunakan Ponytail pada tahapan audit, rancangan, atau implementasi UI yang didukungnya; jangan mengarang kemampuan plugin atau memperlakukan hasilnya sebagai pengganti pengecekan runtime, permission, dan spesifikasi.
- Gunakan plugin pada lebih dari satu tahap: audit sebelum perubahan, review rancangan sebelum coding, dan review hasil setelah coding.
- Terapkan rekomendasi plugin jika sesuai dengan PRD, route/runtime, design token, permission, dan scope akses Durian Farm. Catat rekomendasi relevan yang diterapkan dan yang ditolak beserta alasannya.
- Plugin adalah alat wajib untuk proses redesign ini, tetapi tidak mengalahkan aturan bisnis, kontrak, keamanan, atau fakta runtime.
- Jika plugin tidak tersedia atau tidak dapat dipanggil di lingkungan implementasi, hentikan pekerjaan implementasi UI dan laporkan kendala agar akses plugin dapat disiapkan. Jangan mengklaim plugin telah digunakan.

## 9. Kriteria Handoff

- [ ] Admin melihat navigasi berbasis tugas dan hanya item yang tersedia/diizinkan.
- [ ] Dashboard selalu terlihat sebagai tujuan langsung; empat grup menu memakai nama dan isi yang ditetapkan pada §2.1 setelah dicocokkan dengan route aktual.
- [ ] Maksimal satu grup terbuka; route aktif membuka grup induknya, sedangkan Dashboard memulai dengan seluruh grup tertutup.
- [ ] Sidebar tidak ciut secara default; pengguna dapat memilih mode ciut dan tetap dapat mengenali setiap ikon.
- [ ] Dashboard mempunyai fokus yang jelas, metrik terbatas dan tepercaya, serta tidak menjadi kumpulan panel tanpa prioritas.
- [ ] Pada halaman daftar, search dan satu tombol Filter menjadi kontrol utama; filter lanjutan tidak memenuhi area awal.
- [ ] Tabel, detail, form, dan aksi mengikuti pola visual yang sama.
- [ ] Daftar Desa, Kebun, Produk, dan Varietas hanya menyediakan satu aksi menuju detail; Edit/Hapus berada pada detail dan mengikuti permission.
- [ ] Navigasi tab Panen tampil satu kali pada satu lokasi dan menunjukkan section yang sedang aktif.
- [ ] Filter wilayah hanya menawarkan data operasional terpakai sesuai scope Admin.
- [ ] UI tetap jelas pada desktop, tablet, dan mobile serta dapat digunakan dengan keyboard.
- [ ] Perubahan mempertahankan fungsi, data, API, permission, dan aturan bisnis kecuali dampak lain telah disetujui terpisah.
- [ ] Target dan kondisi runtime dibedakan; tidak ada klaim implementasi tanpa verifikasi.
- [ ] `modern-web-guidance-plugin` digunakan untuk audit, review rancangan, dan evaluasi hasil; bila tidak tersedia, implementasi UI belum dimulai.
- [ ] Ponytail digunakan pada tahap UI yang didukung; ketersediaan, bagian yang dibantu, dan keterbatasannya dilaporkan.
- [ ] Sidebar menampilkan empat grup tugas yang sama dengan PRD: Wilayah & Kebun, Pohon & Perawatan, Panen, dan Administrasi.
- [ ] Dashboard membedakan antrean tindakan terverifikasi dari metrik ringkasan dan tidak menampilkan panel kosong/generik.
- [ ] Detail record mempertahankan konteks relasi dan memberi jalan kembali ke daftar yang sesuai.
- [ ] Operasi massal yang sudah tersedia memperlihatkan cakupan dan ringkasan hasil; redesign tidak menambah operasi baru.
