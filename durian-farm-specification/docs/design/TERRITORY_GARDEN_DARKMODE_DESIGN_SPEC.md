# Design Spec — Detail Wilayah, Kebun, dan Dark Mode

- **Status**: `DRAFT` — mengikuti [`PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md`](../business/PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md)
- **Versi**: 1.2
- **Tanggal**: 2026-12-14
- **Platform**: Web dan Android mobile; komponen mengikuti design system yang sudah ada
- **Design system dasar**: [`DESIGN_SPEC.md`](./DESIGN_SPEC.md), [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md)
- **Rujukan filter wilayah dan katalog referensi**: [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md)

> Perubahan dark mode dalam dokumen ini hanya menyentuh warna. Jangan mengubah layout, ukuran, tipografi, urutan konten, ikon, atau perilaku halaman sebagai bagian dari pembaruan palet.

## 1. Sasaran Pengalaman

- Pengguna langsung memahami bahwa menekan baris akan membuka detail, bukan mengedit data.
- Informasi Desa, Blok, dan Kebun tersusun dengan hierarki dan ringkasan yang mudah dipindai.
- Peta mendukung pemahaman lokasi, tetapi tidak menyamarkan koordinat perkiraan sebagai lokasi presisi.

### Koordinat Desa untuk peta dan lokasi

- Koordinat opsional melekat pada record Desa sebagai titik perwakilan untuk peta/lokasi, dikelola `super_admin`; Petani tidak mengisi koordinat.
- Pada detail Desa, Super Admin berizin dapat mengatur/memperbarui latitude dan longitude. Kedua nilai nullable, diisi bersama, divalidasi pada rentang geografis yang sah, dan tidak menjadi syarat membuat atau melengkapi kebun.
- Sediakan input angka koordinat; pemilih titik peta boleh digunakan bila komponen peta tersedia. Jangan menambah Google Geocoding atau layanan peta baru tanpa spesifikasi dan keputusan terpisah.
- Tampilkan sumber/metode penetapan bila tersedia dan label **Titik perwakilan Desa**. Jangan menyebutnya lokasi presisi semua kebun.
- Cuaca BMKG menggunakan kode wilayah Desa tingkat IV, bukan koordinat ini. Aturan cuaca mengikuti [`BMKG_WEATHER_API_SPEC.md`](./BMKG_WEATHER_API_SPEC.md).
- Perubahan atau penghapusan koordinat hanya memengaruhi fitur peta/lokasi dan cache terkait peta; jangan menyatakan cuaca BMKG berubah karena koordinat.
- Mode gelap mengurangi kesan silau dan tetap mempertahankan kontras, hirarki, serta pemahaman status.
- Soft delete, restore, dan error dependency menggunakan bahasa yang jelas serta tidak memberi rasa aman palsu.

## 2. Pola Interaksi Daftar dan Detail

### Daftar Desa dan Kebun (`/villages`, `/gardens`)

- Baris desktop atau kartu mobile memiliki satu tindakan utama berlabel **Lihat selengkapnya** yang membuka halaman detail.
- Pada daftar Desa dan Kebun, jangan tampilkan tombol **Edit** atau **Hapus**, termasuk di menu aksi baris. Kedua tindakan hanya tersedia pada halaman detail dan hanya bagi pengguna dengan permission terkait.
- Jangan membuat seluruh baris menjadi tombol edit. Baris dapat membuka detail hanya jika pola navigasi tersebut sudah digunakan; tindakan berlabel **Lihat selengkapnya** tetap tersedia dan aksesibel.
- Aksi hapus pada detail memakai dialog konfirmasi, soft delete, dan dependency guard yang berlaku. Jangan menawarkan hapus permanen kepada pengguna umum.
- Aturan ini khusus untuk daftar Desa dan Kebun. Daftar Blok mempertahankan perilaku runtime yang ada sampai direvisi terpisah.
- Pada daftar operasional, tampilkan nama entitas dan konteks parent yang berguna; jangan tampilkan ID hash. Kode Desa tidak diperlukan pada alur pilih wilayah Petani. Aturan kode pada katalog Admin mengikuti [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md).
- Empty, loading, no-search-results, permission denied, dan network error harus memiliki state yang berbeda.

### Detail Desa

Urutan informasi:

1. Breadcrumb dan nama Desa serta konteks administratif. Kode Referensi ditampilkan pada tabel Katalog Referensi Admin sesuai spec katalog; bukan pada pemilih Desa Petani.
2. Kecamatan dan Kabupaten/Kota.
3. Ringkasan tiga angka: **Blok**, **Kebun**, **Pohon**.
4. Peta lokasi jika koordinat valid tersedia, lalu lokasi tekstual sebagai alternatif.
5. Aksi **Edit** dan **Hapus** (bila didukung) berada di halaman detail, sesuai permission dan aturan dependency.

Bagian **Lokasi perwakilan Desa** hanya mengelola koordinat untuk peta/lokasi lain dan hanya dapat diubah Super Admin berizin. Bagian ini menampilkan status **Sudah diatur/Belum diatur**, nilai latitude/longitude untuk Admin, dan sumber/metode koordinat bila tersedia. Koordinat opsional dan tidak mengubah pemilihan wilayah Petani maupun prakiraan cuaca. Cuaca BMKG memakai kode wilayah Desa tingkat IV; aturan integrasi mengikuti [`BMKG_WEATHER_API_SPEC.md`](./BMKG_WEATHER_API_SPEC.md).

Jumlah hanya menghitung data dalam cakupan user. Label angka tidak boleh menyiratkan data lintas scope. Jika ringkasan gagal dimuat, tampilkan status error di area ringkasan dan pertahankan informasi dasar.

### Detail Blok

Urutan informasi:

1. Breadcrumb Desa → Blok dan nama Blok; tidak menampilkan kode Blok. Kode Desa tidak dibutuhkan sebagai label di alur pilihan wilayah.
2. Status persetujuan bila berlaku dan diizinkan.
3. Nama Desa induk.
4. Ringkasan **Kebun** dan **Pohon** pada Blok.
5. Peta dari koordinat Blok. Bila yang tersedia hanya koordinat Desa, beri label **Perkiraan lokasi Desa**.
6. Tombol **Edit** dan aksi sesuai permission.

Tidak perlu menampilkan jumlah Blok di halaman Blok sebagai metrik turunan; identitas Blok sudah menjadi konteks halaman.

### Detail Kebun

Urutan konten responsif:

1. **Identitas Kebun**: nama, status, dan indikator lokasi belum lengkap bila berlaku. Jangan tampilkan kode Kebun.
2. **Lokasi**: Blok, Desa, luas, koordinat/peta bila ada, deskripsi.
3. **Pemilik dan petani bertugas**: daftar nama yang dapat dilihat user.
4. **Pohon**: jumlah total dan daftar seluruh pohon dalam kebun; setiap baris menampilkan identitas, varietas, umur/status sesuai data yang tersedia.
5. **Aktivitas**: riwayat kebun dengan tanggal, jenis, dan tautan detail sesuai permission.
6. **Hasil panen**: laporan kebun dalam periode yang dipilih/tersedia, dengan label periode dan satuan.
7. Aksi kontekstual **Edit** dan **Hapus** (bila didukung) berada di halaman detail, sesuai permission dan aturan dependency.

Desktop dapat menggunakan tab bagian jika struktur halaman existing memang sudah demikian; mobile mengutamakan bagian berurutan dengan heading jelas. Jangan menaruh daftar besar seluruh pohon, semua aktivitas, dan laporan panen dalam satu tabel padat di layar kecil. Gunakan daftar bertahap/paginasi dan tautan **Lihat semua** bila sesuai kemampuan produk.

## 3. Form Wilayah dan Kebun

### Pelengkapan lokasi administratif Desa

- Form **Lengkapi data** menggunakan field berlabel tetap: **Provinsi**, **Kabupaten/Kota**, **Kecamatan**, **Desa**, lalu **Blok**. Tahap ini dipakai setelah Kebun dibuat dengan Nama Kebun saja.
- Urutan pilihan mengikuti hirarki. Field berikutnya disabled sampai nilai parent terpilih dan opsi tersedia.
- Ketika parent berubah, nilai anak yang tidak lagi cocok dihapus dan pengguna diberi pesan singkat bahwa pilihan lanjutan perlu dipilih ulang.
- Dataset panjang memakai pencarian dalam pilihan, bukan dropdown sangat panjang yang perlu digulir terus.
- Dalam alur **Lengkapi data** Petani, tingkat parent dipilih berturut-turut sehingga opsi Desa menampilkan nama Desa saja; pencarian Desa hanya berdasarkan nama dan tidak mencari kode. ID/parent administratif membedakan record bernama sama.
- Daftar operasional Desa, Blok, dan Kebun hanya menampilkan pencarian serta tombol **Filter**. Panel filter memuat pilihan wilayah bertingkat dari data operasional terpakai saja, status bila relevan, chip filter aktif, dan Reset. Detail definisi wilayah aktif ada pada [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md).
- Jika katalog gagal dimuat, tampilkan **Daftar wilayah belum dapat dimuat** dengan tombol coba lagi; jangan membuka input bebas sebagai fallback diam-diam.
- Kode tampilan khusus hanya untuk Desa. Jangan meminta pengguna memasukkan ID hash atau kode Blok/Kebun/Pohon.

### Form Kebun

- Alur awal Petani hanya meminta nama Kebun dan langsung mencatat kebun tanpa status Draft atau teks Desa sementara.
- Gunakan satu alur **Lengkapi data** untuk Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok, dan luas m². Tandai kebun dengan lokasi belum lengkap sampai data tersimpan; patokan/deskripsi opsional.
- Kebijakan akses fitur operasional sebelum lokasi lengkap belum diputuskan dan perlu ditetapkan sebelum implementasi.
- Relasi Desa/Blok harus memakai ID. Tidak ada nama Desa bebas untuk dihubungkan otomatis atau dipakai sebagai grouping.
- Katalog pilihan wilayah mencakup Indonesia secara bertingkat; halaman Admin menampilkan Desa/Blok yang sudah digunakan oleh kebun. Setiap Desa yang mulai digunakan menyediakan minimal 30 Blok awal secara lazy/idempoten.
- Blok dipilih sebagai pengelompokan setelah konteks Desa lengkap. Mengganti Desa membersihkan pilihan Blok yang tidak cocok dan memberi penjelasan.
- Jangan meminta atau menampilkan nomor/kode Kebun.
- Longitude/latitude tidak ditampilkan pada alur Petani versi ini.
- Setelah kebun dibuat, tampilkan toast singkat dan tetap di dashboard. Kartu kebun menampilkan status lokasi serta akses **Lengkapi data**; jangan tampilkan layar sukses terpisah.
- Jangan meminta luas atau patokan pada form awal. Data opsional yang belum tersedia ditandai secara eksplisit.

## 4. Peta dan Kejujuran Lokasi

- Render marker hanya dari latitude/longitude valid milik entitas yang sedang dilihat atau dari sumber parent yang diberi label perkiraan.
- Sertakan nama lokasi dalam teks. Jangan memakai marker warna sebagai satu-satunya identifikasi.
- Jika koordinat kosong: **Lokasi belum ditambahkan**. Jika peta gagal: **Peta tidak dapat dimuat**, dengan alamat administratif/koordinat yang tetap tersedia bila boleh ditampilkan.
- Jika data berasal dari koordinat Desa untuk mewakili Blok, tampilkan **Perkiraan lokasi Desa** dan jangan menempatkannya sebagai pin persis pada Blok.
- Jangan mengekspos koordinat sensitif kepada role/publik yang tidak berwenang. Aturan privasi QR publik tetap berlaku.
- Peta wajib mencantumkan atribusi vendor sesuai syarat penyedia yang kelak dipilih.

## 5. Soft Delete dan Restore

- Dialog hapus hanya muncul setelah pengguna memilih **Hapus**.
- Copy singkat: **“Desa [nama] akan dipindahkan ke data terhapus. Data dapat dipulihkan oleh Super Admin sesuai kebijakan sistem.”** Sesuaikan objek dan kalimat menurut dependency yang diketahui.
- Jika penghapusan tertahan karena data anak/riwayat, jelaskan data terkait dan langkah aman; jangan menawarkan penghapusan cascade tanpa dukungan aturan.
- Daftar aktif tidak menampilkan record soft-deleted. Hindari toast **Berhasil dihapus permanen**.
- Area **Data Terhapus** hanya terlihat untuk `super_admin`; tampilkan jenis data, nama, kode Desa bila relevan, tanggal penghapusan, parent, dan indikator dependency yang memang tersedia. Jangan tampilkan ID hash.
- Aksi **Pulihkan** memiliki konfirmasi ringan dengan nama record. Konflik uniqueness/dependency ditampilkan spesifik; kegagalan tidak menampilkan sukses.
- Pemulihan parent dan child adalah aksi berbeda kecuali cascade telah disetujui secara eksplisit.
- Purge/retensi otomatis bukan tombol umum. Riwayat audit menyampaikan hasil dengan akses terbatas.

## 6. Dark Mode — Pembaruan Warna Saja

Pertahankan semua dimensi komponen dan visual hierarchy dari mode saat ini. Aplikasikan token semantic berikut sebagai **usulan palette dark mode**. Nilai final perlu diperiksa dengan contrast checker pada teks, border, kontrol, fokus, chart, dan state disabled.

| Token | Usulan Dark | Pemakaian |
|---|---|---|
| `background` | `#1B211D` | Latar aplikasi; charcoal hangat kehijauan yang sedikit terangkat dari hitam |
| `surface` | `#252D27` | Permukaan halaman, tabel, dialog |
| `surfaceRaised` | `#303A33` | Kontrol sekunder, header tabel, hover lembut |
| `primary` | `#A5C7A9` | Aksi utama dan tautan aktif |
| `primaryHover` | `#BDD6BF` | Hover/pressed yang tetap lembut |
| `onPrimary` | `#233027` | Teks/ikon pada tombol primary |
| `primarySubtle` | `#2B3A30` | Navigasi aktif dan sorotan terpilih |
| `textPrimary` | `#F0F2EC` | Teks utama dan angka |
| `textSecondary` | `#BEC7BF` | Label dan metadata |
| `outline` | `#8B988D` | Batas input dan kontrol |
| `divider` | `#3B453E` | Garis pemisah |
| `success` | `#A3CCA8` | Status sukses dengan ikon/label |
| `warning` | `#E2C885` | Status perhatian dengan ikon/label |
| `error` | `#E7A69C` | Error dan aksi destruktif dengan ikon/label |
| `info` | `#A9C8DB` | Status informasi dengan ikon/label |

### Aturan penerapan

- Tukar nilai token dark saja. Jangan ubah token light mode, jarak, radius, elevation, tinggi baris, atau susunan komponen.
- Gunakan warna status hanya sebagai sinyal pendamping label/ikon; jangan gunakan merah/hijau sebagai satu-satunya penanda.
- Pertahankan permukaan matte dan pemisahan lewat perbedaan nilai warna tipis; hindari glow, gradient dekoratif, atau shadow terang.
- Teks sekunder tetap jelas pada layar redup. Hindari opacity rendah untuk label penting.
- Fokus keyboard, hover, pressed, selected, disabled, error, loading, dan skeleton harus memakai pasangan warna yang dapat dibedakan.
- Foto/peta/ilustrasi tidak diberi filter warna global yang mengubah makna data. Legenda chart menggunakan palet aksesibel yang konsisten.
- Hormati pengaturan tema aplikasi/perangkat yang sudah tersedia tanpa mengubah alur pengaturan.

### Pemeriksaan visual

- Verifikasi teks normal terhadap semua permukaan memakai target kontras WCAG 2.2 AA (4.5:1); teks besar minimal 3:1.
- Verifikasi border input, ikon informatif, marker, dan indikator fokus dengan target kontras non-teks minimal 3:1 terhadap warna sekitar.
- Periksa komponen disabled agar tetap terbaca sebagai disabled dan tidak menyerupai nilai aktif.
- Tinjau pada layar ponsel dengan brightness rendah/tinggi, termasuk tabel, peta, dialog hapus, dan daftar terhapus.
- Ini kriteria design QA; angka palette pada tabel belum berstatus terverifikasi sampai pengukuran pasangan foreground/background diselesaikan.

## 7. Copy dan State Antarmuka

Gunakan frasa pendek dan langsung:

| Kondisi | Copy yang disarankan |
|---|---|
| Data belum tersedia | **Belum ada data untuk ditampilkan.** |
| Koordinat tidak tersedia | **Lokasi belum ditambahkan.** |
| Titik parent dipakai | **Perkiraan lokasi Desa** |
| Katalog wilayah gagal | **Daftar wilayah belum dapat dimuat. Coba lagi.** |
| Peta gagal | **Peta tidak dapat dimuat. Informasi lokasi tetap tersedia di bawah.** |
| Agregat gagal | **Ringkasan belum dapat dimuat. Coba lagi.** |
| Hapus berhasil | **Data dipindahkan ke Data Terhapus.** |
| Restore berhasil | **Data berhasil dipulihkan.** |
| Restore konflik | **Data belum dapat dipulihkan karena nama atau kode Desa sudah digunakan. Periksa data aktif terlebih dahulu.** |

Jangan mengklaim keberhasilan sebelum server mengonfirmasi. Pertahankan input pada validasi atau kegagalan jaringan.

## 8. Aksesibilitas dan Responsif

- Tombol **Lihat detail**, **Edit**, **Hapus**, dan **Pulihkan** memiliki nama aksesibel yang menyebut entitas bila konteks tidak jelas.
- Fokus keyboard terlihat pada semua latar dark; urutan fokus mengikuti susunan baca.
- Peta mempunyai alternatif teks dan heading yang bermakna bagi pembaca layar.
- Warna status selalu disertai label; chart menyertakan label/nilai tekstual.
- Pada Android, aksi utama memiliki target sentuh sesuai Design Spec dasar, label tidak terpotong pada skala teks besar, dan daftar dapat dipakai dengan keyboard eksternal.
- Pada lebar sempit, gunakan layout yang sudah ada; tabel dapat menjadi kartu sesuai breakpoint sistem yang ada. Perubahan ini tidak menetapkan breakpoint atau mengubah struktur halaman.

## 9. Checklist Handoff

- [ ] Daftar Desa dan Kebun hanya menyediakan **Lihat selengkapnya**; Edit/Hapus hanya tersedia di detail. Daftar Blok tidak berubah oleh persyaratan ini.
- [ ] Tombol Edit terpisah, berlabel, dan mengikuti permission.
- [ ] Agregat dan detail menggunakan scope yang sama dengan server.
- [ ] Peta menandai akurasi lokasi dan memiliki fallback tekstual.
- [ ] Form hirarki Desa mencegah kombinasi wilayah yang salah.
- [ ] Kebun dapat dibuat langsung dengan Nama Kebun saja tanpa status Draft; dashboard menandai lokasi belum lengkap.
- [ ] Lengkapi data memuat wilayah kanonik, Blok yang benar, dan luas m²; penyimpanan memperbarui indikator kelengkapan.
- [ ] Pemilih wilayah Petani menampilkan nama Desa saja dan tidak mencari dengan kode; tabel Katalog Referensi Admin menampilkan Kode Referensi tunggal dan Wilayah Administratif tanpa Kode Induk/Sumber-Versi.
- [ ] Filter Desa, Blok, dan Kebun mengikuti pola bertingkat yang sesuai per halaman dan tidak memuat seluruh opsi nasional sekaligus.
- [ ] ID hash dan kode Blok/Kebun/Pohon tidak ditampilkan.
- [ ] Setelah kebun dibuat, toast singkat tampil dan Petani tetap di dashboard; kartu kebun membuka alur **Lengkapi data**.
- [ ] Detail Kebun menyediakan akses ke daftar Pohon, Aktivitas, dan Hasil Panen.
- [ ] Hapus dan restore memiliki state konfirmasi, sukses, dependency error, dan konflik.
- [ ] Restore tidak terlihat/terakses oleh role selain `super_admin`.
- [ ] Dark mode menerapkan perubahan warna saja.
- [ ] Seluruh pasangan warna penting sudah diverifikasi sebelum status palette dinaikkan dari `DRAFT`.
