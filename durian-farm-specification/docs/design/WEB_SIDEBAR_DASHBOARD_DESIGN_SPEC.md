# Design Spec Web — Sidebar dan Dashboard Durian Farm

- **Status**: `DRAFT` — target UI Petani disetujui untuk dokumentasi; implementasi belum diverifikasi.
- **Versi**: 0.4
- **Tanggal**: 2026-12-16
- **PRD**: [`PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md`](../business/PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md)
- **Target ID/kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md)
- **Filter wilayah dan Katalog Referensi Admin**: [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md)
- **PRD induk**: [`PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md)
- **Design system**: [`DESIGN_SPEC.md`](./DESIGN_SPEC.md) dan [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md)

> Cakupan revisi ini hanya UI web role `petani`. UI `super_admin` ditunda ke tahap berikutnya. Target permission `sync.access` untuk Petani dicatat sebagai kebutuhan produk; backend runtime harus diselaraskan sebelum UI menampilkan sinkronisasi sebagai aktif.

> **Revisi UI Petani:** navigasi Dashboard → Kebun (Dashboard Kebun dan daftar kartu) → Pohon (Dashboard Pohon dan daftar) → Aktivitas/Perawatan → Panen pada §2–§6 menjadi target terbaru. Admin tidak termasuk revisi ini.

> **Revisi UX Petani 15 Desember 2026:** terapkan urutan informasi **ringkasan → perlu tindakan → shortcut pekerjaan → aktivitas terbaru**. Utamakan tautan yang langsung membuka objek serta bagian yang perlu diselesaikan.

> **Arahan penyegaran Petani 16 Desember 2026:** tahap desain pertama hanya untuk panel Petani. Prioritaskan penggunaan aplikasi mobile di kebun dan web responsif di HP/laptop. Pengguna berusia sekitar 20–35 tahun dan percaya diri memakai aplikasi digital; frekuensi tugas dan halaman yang paling bermasalah belum tervalidasi. Karena beberapa bagian terasa overload, sederhanakan kepadatan dan pengulangan tanpa menebak tugas paling sering atau menghapus fitur. Panel Super Admin tetap di luar cakupan tahap ini.

## 1. Tujuan UX

- Menjadikan kebun yang dipilih sebagai konteks untuk semua pekerjaan Petani.
- Memisahkan Dashboard Petani global dari Dashboard Kebun.
- Menempatkan cuaca di Dashboard Kebun, bukan Dashboard Petani global.
- Menjaga hubungan pohon, pengukuran, QR, aktivitas, dan panen dengan kebun yang sedang dibuka.
- Membuat navigasi Petani sederhana dan tidak padat.
- Menjaga tampilan tenang, terbaca, konsisten dengan style Durian Farm, dan tidak padat.
- Menampilkan keadaan data secara jujur: tersedia, kosong, loading, gagal, tidak berizin, dan tidak tersedia.
- Mengurangi kepadatan visual dengan hierarki informasi, ruang antarbagian yang cukup, serta detail sekunder yang dapat dibuka saat diperlukan.
- Menjaga tugas lapangan tetap nyaman di HP: konteks kebun/pohon mudah terlihat, kontrol utama mudah dijangkau dan disentuh, form pendek, serta tidak memerlukan scroll horizontal.
- Menjaga web Petani berfungsi baik di HP, tablet, dan laptop; tampilan web HP harus tetap menyediakan fitur dan konteks yang sama tanpa mengecilkan layout desktop begitu saja.
- Mempertahankan akses keyboard pada web dan memperlihatkan status offline/sinkronisasi secara jujur pada perangkat mobile.

## 2. Model Navigasi Sidebar

### 2.1 Hirarki

```text
Dashboard Petani
Kebun
  Dashboard Kebun
  Kebun (daftar kartu)
Pohon
  Dashboard Pohon
  Pohon (daftar kartu)
Aktivitas/Perawatan
Panen
```

Dashboard Kebun mengikuti kebun aktif yang dipilih dari kartu kebun. Dashboard Pohon adalah ringkasan seluruh pohon dalam scope Petani; tautan pohon dari Dashboard Kebun tetap membuka daftar yang difilter ke kebun aktif. Aktivitas/Perawatan dan Panen dapat diakses dari navigasi Petani dan harus selalu memperlihatkan/menjaga konteks kebun asal.

### 2.2 Perilaku grup accordion

- Dashboard dan Kebun adalah tujuan yang mudah ditemukan. Daftar kebun di Dashboard maupun halaman Kebun menggunakan komponen kartu yang sama.
- Pohon memiliki Dashboard Pohon dan daftar pohon. Aktivitas/Perawatan dan Panen menjadi akses Petani yang mudah ditemukan.
- Dari Dashboard Kebun, bagian Pohon, Catatan Kebun, dan Panen tetap menyediakan akses lokal dengan filter kebun aktif.
- Link aktif dan nama kebun aktif harus jelas. Beri jalan kembali ke **Kebun** tanpa kehilangan konteks yang tidak tersimpan.
- Jangan membuat link ke route yang belum tersedia atau menggandakan halaman hanya untuk memenuhi struktur visual.

### 2.3 Desktop, tablet, dan mobile web

- Desktop: sidebar tetap di kiri dan dapat diciutkan. Kontrol ciutkan sidebar terpisah dari accordion grup.
- Laptop: prioritaskan lebar konten yang terbaca; jangan membentangkan tabel dan form hingga informasi terkait berjauhan. Pertahankan sidebar dan header tanpa mengorbankan ruang kerja utama.
- Web HP: navigasi menjadi drawer yang dapat dibuka dengan tombol berlabel. Konten memakai satu kolom bila diperlukan, tindakan utama tetap terlihat, dan tabel padat berubah menjadi daftar/kartu yang menyampaikan field penting serta aksi yang tersedia.
- Aplikasi mobile: gunakan pola navigasi dan kontrol yang sesuai komponen mobile; jangan menyalin shell sidebar web ke aplikasi mobile. Pertahankan nama, konteks, aturan, dan state produk yang sama.
- Pada HP di kebun, hindari aksi penting yang hanya tersedia lewat hover, target sentuh yang kecil, form panjang tanpa pengelompokan, dan field yang harus diketik ulang padahal konteksnya sudah diketahui.
- Breakpoint harus diuji pada lebar ponsel, tablet, dan laptop yang digunakan proyek; konten tidak boleh terpotong, bertumpuk, atau memerlukan scroll horizontal.
- Sidebar tidak dapat digeser atau di-scroll ke kanan/kiri; tidak ada overflow horizontal pada halaman global. Lebarnya stabil dan konten utama menyesuaikan ruang yang tersedia.
- Sidebar ciut: ikon bermakna dengan tooltip/nama aksesibel. Judul grup tetap bukan link.
- Tablet/lebar kecil: sidebar menjadi drawer dengan scrim; navigasi sukses menutup drawer.
- Keyboard: fokus terlihat dan berurutan sesuai menu; `Esc` menutup drawer; status halaman aktif diumumkan screen reader.
- Breadcrumb dan judul halaman memakai nama tujuan yang sama.

### 2.4 Perilaku berdasarkan role

- Dokumen ini hanya menetapkan UI role Petani. UI Super Admin tidak diubah.
- Petani hanya melihat kebun dan data operasional dalam scope akun.
- Dashboard Petani global tidak menampilkan panel cuaca; cuaca mengikuti kebun aktif di Dashboard Kebun.
- Petani membuka QR dari detail pohon dan dapat mencetak lembar QR per kebun dari Dashboard Kebun; tidak ada Pusat QR global pada navigasi Petani.
- Status sinkronisasi yang tampil adalah status akun/perangkat Petani sendiri; log audit/sinkronisasi global tidak ditampilkan.
- Route langsung tetap memeriksa izin di backend dan menolak akses tanpa membocorkan data.
- Route yang dibuka langsung tanpa izin menampilkan pesan akses ditolak tanpa membocorkan data.

## 3. Struktur Dashboard

### 3.1 Dashboard Petani global

- Menampilkan ringkasan **Jumlah kebun**, **Luas total area kebun**, **Jumlah pohon**, **Panen**, dan **Revenue** sesuai scope Petani.
- Pilihan unit Panen **kg/butir** berlaku pada Dashboard Petani dan Dashboard Kebun; kedua nilai panen tersimpan/dihitung terpisah dan tidak dikonversi.
- Revenue menggunakan format Rupiah. Jika sumber nilainya belum tersedia, tampilkan **Belum tersedia**, bukan Rp0 atau estimasi.
- Daftar kebun menggunakan kartu dengan komponen visual yang sama seperti bagian Kebun. Tampilkan nama, konteks Desa/Blok bila tersedia, serta status kelengkapan lokasi; jangan tampilkan nomor/kode Kebun, luas, atau populasi pohon pada kartu. Kebun yang belum lengkap menonjolkan **Lokasi belum lengkap · Lengkapi data**.
- Seluruh kartu kebun dapat ditekan untuk membuka kebun. Kartu menjadi satu target interaksi; jangan menambahkan tombol buka terpisah.
- Tampilkan aksi **Daftarkan kebun** hanya jika diizinkan.
- **Lanjutkan kebun terakhir** menampilkan maksimal satu kartu untuk kebun yang terakhir dibuka, dengan pola kartu kebun yang sama; sembunyikan bila belum ada riwayat.
- **Aktivitas terbaru** menampilkan beberapa catatan lintas kebun. Setiap item menyebut tanggal, jenis, dan nama kebun asal serta membuka detail dengan konteks yang tepat.
- **Perlu dilengkapi** hanya muncul jika sistem mengetahui data kebun/pohon belum lengkap dan ada tindakan langsung. Beri penekanan visual berupa ikon peringatan, label **Perlu tindakan**, dan jumlah item belum lengkap bila tersedia. Gunakan warna warning berkontras dan teks/ikon; status tidak bergantung pada warna saja. Jangan membuat alarm generik atau menyimpulkan data hilang dari kegagalan API.
- Jangan tampilkan cuaca, angka administrasi Desa/Blok, atau ringkasan kebun lain di luar scope akun.
- Form **Daftarkan kebun** hanya meminta nama kebun. Bila tidak ada kebun, tampilkan empty state yang menjelaskan keadaan dan CTA tersebut.
- Bagian aktivitas/pengingat dapat disembunyikan bila kosong. Bedakan empty state dari error; kegagalan memuat bagian tersebut tidak boleh menyembunyikan metrik atau daftar kebun yang berhasil dimuat.
- Urutkan isi agar pengguna dapat menentukan langkah berikutnya: metrik ringkas, **Perlu tindakan** bila ada, lalu akses ke kebun dan aktivitas terbaru. CTA **Lengkapi data** membuka objek yang dimaksud, bukan halaman umum.
- Prioritas hanya berasal dari kondisi yang diketahui dan dapat ditindaklanjuti. Jangan menyimpulkan masalah dari panel yang gagal dimuat.

### 3.2 Dashboard Kebun

Setelah memilih kebun, tampilkan nama kebun, nomor, serta Desa/Blok sebagai konteks persisten. Isi halaman hanya berasal dari kebun ini. Ringkasan dashboard menggunakan kartu dengan gaya visual seragam dengan Dashboard Petani, tetapi nilainya hanya untuk kebun aktif. Jumlah kebun diberi konteks **1 kebun aktif** agar tidak disangka total kebun Petani.

1. **Ringkasan**: jumlah kebun aktif (1), luas kebun, jumlah pohon, panen kg/butir, dan revenue.
2. **Ringkasan & Cuaca** untuk kebun aktif.
3. **Info Kebun**: luas m², patokan/deskripsi, serta status kelengkapan data.
4. **Pohon**: jumlah pohon dan ringkasan status; tautan membuka daftar pohon yang difilter ke kebun ini.
5. **Catatan Kebun/Aktivitas**: catatan terakhir serta aksi **Tambah catatan**.
6. **Panen**: ringkasan berdasarkan periode, sesi terakhir, serta akses ke laporan.

Gunakan ringkasan yang mudah dipindai. Hindari pengulangan angka, kartu bersarang, dashboard panjang tanpa hierarki, dan tabel besar yang menyatukan semua jenis data.

Dashboard Kebun menjadi titik mulai pekerjaan untuk satu kebun. Tampilkan shortcut **Pohon**, **Aktivitas/Perawatan**, dan **Panen** setelah ringkasan inti, dengan konteks nama kebun tetap terlihat. Bagian tindakan yang perlu dilengkapi dapat diletakkan lebih awal bila memang memerlukan perhatian.

- Pada ringkasan Pohon, tandai pohon yang data tanamnya belum lengkap memakai ikon dan label **Data tanam belum lengkap**; kartu membuka detail pohon untuk pelengkapan data.
- Shortcut aktivitas membuka daftar/form dengan kebun aktif sudah terpilih. Shortcut panen membuka sesi dan hasil dari kebun aktif.
- Panel aktivitas/panen hanya menampilkan beberapa item terbaru dengan tanggal dan tautan ke riwayat lengkap. Hindari tabel panjang pada dashboard.

### 3.3 Detail Pohon

- Detail selalu menyebut nama kebun asal pohon dan identitas pohon berbasis nama/konteks; jangan menampilkan ID hash atau kode pohon.
- Pengukuran baru dan histori tersedia di detail pohon; catatan baru menambah histori.
- QR dapat dilihat/digunakan dari detail pohon sesuai permission; jangan meminta Petani membuka pusat QR administrasi.

### 3.4 Catatan Kebun dan Panen

- **Aktivitas/Perawatan** adalah satu tujuan untuk histori dan pencatatan semua jenis aktivitas Petani yang tersedia: penyiraman, pemupukan, penyemprotan, pruning, pembungaan, dan perkembangan buah.
- Form memakai alur bertahap: pilih jenis aktivitas → pilih sasaran serta kebun/pohon bila didukung → isi rincian aktivitas. Dari Dashboard Kebun, kebun aktif terpilih otomatis dan tidak diminta ulang.
- Pilihan **Per pohon/Per kebun** hanya tampil jika didukung kontrak API untuk jenis aktivitas tersebut. Jangan memperluas dukungan sasaran melalui UI saja. Jika sasaran kebun dipilih, simpan satu catatan kebun tanpa catatan duplikat per pohon.
- Tampilkan hanya field relevan: penyiraman (metode dan volume opsional), pemupukan (metode, produk, dosis), penyemprotan (rincian yang tersedia), pruning (jenis dan catatan), pembungaan/perkembangan buah (status/tahap yang tersedia). Ikuti validasi API dan jangan mengarang field.
- Produk dipilih di dalam form pemupukan/penyemprotan, tanpa menu master produk Petani.
- Dari tujuan global `/activities`, minta kebun sebelum pohon agar pilihan pohon tidak tercampur lintas kebun.
- Panel **Filter riwayat** dapat dibuka saat dibutuhkan dan mengelompokkan filter kebun, sasaran, rentang tanggal, serta pencarian pohon/kebun. Jenis aktivitas mengikuti tab aktif. Tampilkan filter aktif, reset filter, validasi tanggal, empty/error/loading state, dan pagination.
- Histori menampilkan tanggal, jenis perawatan, sasaran, kebun/pohon terkait, pencatat, serta rincian dan catatan.
- Kesalahan validasi ditampilkan dekat field, input lain dipertahankan, dan fokus diarahkan ke kesalahan pertama. Setelah berhasil, beri konfirmasi singkat serta akses ke catatan baru.
- **Panen** memuat sesi, catatan hasil per pohon, dan laporan dalam konteks kebun aktif.

### 3.5 Dashboard Pohon Petani

- Merangkum seluruh pohon dalam scope akun Petani, bukan satu pohon atau hanya kebun yang sedang aktif.
- Tampilkan kartu ringkasan jumlah seluruh pohon, pohon Aktif, pohon Perlu dipantau (Sakit + Dipantau), dan Data tanam belum lengkap. Angka berasal dari agregat seluruh scope akun, bukan item pada halaman paginasi.
- Tampilkan bagian **Pohon perlu diperhatikan** untuk pohon Sakit/Dipantau dan pohon tanpa tanggal tanam maupun umur tanam. Setiap item menampilkan identitas pohon, nama kebun, dan status/alasan.
- Sediakan pencarian serta filter kebun, varietas, status, dan data tanam belum lengkap; filter daftar tidak mengubah nilai ringkasan agregat.
- Tampilkan daftar kartu pohon yang dapat dibuka.
- Kartu pohon menampilkan nama pohon bila ada, nama kebun asal, varietas, status, serta umur/tanggal tanam jika tersedia. Nama kebun wajib terlihat; ID hash internal tidak ditampilkan. Kode identifikasi ringkas dapat ditampilkan pada detail dan lembar QR.
- Jika tanggal tanam dan umur tanam sama-sama tidak tersedia, kartu menampilkan badge **Data tanam belum lengkap** dengan tautan langsung ke detail pohon.
- Gunakan penanda **Data tanam belum lengkap** yang sama pada daftar pohon di Dashboard Kebun dan Dashboard Pohon, dengan ikon plus teks; jangan memakai warna saja sebagai penanda.
- Detail pohon memuat identitas melalui kode tampilan ringkas/nama/konteks, pengukuran & riwayat, QR sesuai izin, serta riwayat pemupukan/perawatan dan panen untuk pohon itu. Jangan menampilkan ID hash.
- Dashboard Kebun Petani menyediakan **Cetak label QR** untuk mencetak pohon di kebun terpilih saja. Ikuti template lembar QR panel Admin dan `TREE_PRINTED_LABEL_SPEC.md`: sediakan pilihan kertas A3/A3+/A4/A5, orientasi halaman otomatis berdasarkan kapasitas terbanyak, jarak antarlabel 0 mm, dan garis potong tipis bersama. Kode cetak disusun dua baris di kanan QR: awalan kebun 1–3 huruf di atas dan nomor urut dua digit `01–99` di bawah. Rancangan modul QR tebal untuk penggunaan outdoor masih DRAFT; pertahankan matriks/token QR dan quiet zone, lalu uji keterbacaan cetak sebelum disetujui. Preview menunjukkan jumlah label per halaman dan total halaman. Semua data harus dibatasi oleh akses Petani ke kebun itu; cetak satu pohon dan cetak massal Admin memakai aturan lembar yang sama.
- Dari Dashboard Kebun, shortcut Pohon tetap membatasi daftar pada kebun aktif; dashboard lintas kebun tidak boleh menghilangkan label kebun asal.

### 3.6 Form tambah pohon

- Form awal hanya meminta kebun dan varietas. Sistem membuat ID hash internal secara otomatis; UI tidak menampilkan ID sebagai kode.
- Data penanaman/kelengkapan pohon dilengkapi kemudian melalui **Lengkapi data pohon** di detail pohon.
- Runtime saat ini masih mempunyai validasi kode pohon. Saat migrasi, field/validasi legacy itu perlu dilepas atau dibuat kompatibel agar pembuatan pohon target tidak mensyaratkan kode tampilan.

## 4. Cuaca dalam Dashboard Kebun

- Data target berasal dari API prakiraan BMKG melalui backend Durian Farm sesuai [`BMKG_WEATHER_API_SPEC.md`](./BMKG_WEATHER_API_SPEC.md). Lokasi ditentukan memakai kode wilayah tingkat IV Desa terkait dengan kebun aktif, bukan koordinat input Petani. Jangan mengarang kondisi, prakiraan, nilai, atau timestamp.
- Hierarki: label **Cuaca**, nama kebun acuan, kondisi/nilai beserta satuan bila tersedia, waktu pembaruan, dan aksi perbarui bila didukung.
- Ikon melengkapi teks dan tidak menggantikan label.
- Desktop: satu panel horizontal penuh lebar. Mobile/tablet: isi membungkus tanpa scroll horizontal.
- State wajib:
  - **Memuat**: indikator sederhana berlabel.
  - **Tersedia**: data provider, lokasi, dan timestamp jika API menyediakannya.
  - **Belum tersedia**: API tidak memberikan data untuk lokasi.
  - **Gagal memuat**: penjelasan ringkas dan **Coba lagi** bila tersedia.
- Error cuaca hanya berlaku pada panel; metrik dashboard lain tetap dapat digunakan.
- Data cache/kedaluwarsa harus menunjukkan waktu update yang benar, bukan kesan real-time.
- Atribusi **Sumber: BMKG** tampil jelas di dalam panel atau tepat di sebelah prakiraan.
- Jika kode wilayah BMKG Desa tidak tersedia/cocok, tampilkan **Kode wilayah cuaca belum tersedia**. Tampilkan nama Desa dan label **Prakiraan BMKG tingkat Desa** saat data tersedia; jangan mengambil lokasi global, perangkat pengguna, atau kebun/Desa lain.
- Tampilkan prakiraan untuk 3 hari sesuai data BMKG. Jangan menyebutnya kondisi real-time atau menjanjikan cakupan prakiraan lebih panjang.
- Lokasi cuaca selalu berasal dari kebun yang sedang dibuka; jangan menggunakan pilihan lokasi global atau lokasi kebun lain.
- Panel cuaca hanya tampil pada Dashboard Kebun, bukan Dashboard Petani global.

## 5. Cakupan Data dan Sinkronisasi Petani

### 5.1 Batas kebun aktif

- Semua daftar pohon, pengukuran, catatan, dan panen memakai konteks kebun yang dipilih.
- Saat Petani mengganti kebun, konten dan filter yang terikat kebun diperbarui; cegah aksi simpan bila konteksnya belum jelas.
- Bila pohon dipilih dari pencarian, tampilkan nama kebun asal sebagai konteks sebelum menyimpan catatan.
- Scope akun tetap divalidasi backend; UI tidak dapat memperluas data melalui pencarian atau URL.

### 5.2 `sync.access` untuk Petani

- Target produk memberikan `sync.access` kepada role `petani` untuk bootstrap, push, dan pull data dalam scope akun/kebunnya.
- Permission ini tidak memberi akses ke log sinkronisasi global, administrasi, atau kebun Petani lain.
- Tampilkan status sinkron personal dan waktu sinkron terakhir bila tersedia. Aksi sinkron hanya muncul saat dapat dijalankan.
- Gagal, konflik, dan data lokal menunggu sinkron harus memiliki label teks serta langkah lanjut; jangan menyebut perubahan tersinkron sebelum server mengonfirmasi.
- Matriks runtime saat ini belum memberikan `sync.access` kepada Petani. Ini target produk dan memerlukan penyelarasan backend sebelum fitur diaktifkan.

## 6. State Dashboard

| State | Perilaku UI |
|---|---|
| Memuat pertama kali | Kerangka dashboard dengan skeleton sederhana; jangan tampilkan angka `0` sementara. |
| API parsial berhasil | Panel gagal menunjukkan error sendiri; data valid dari panel lain tetap tersedia. |
| Data tersedia | Nilai, unit/periode, lokasi, dan waktu update sesuai respons. |
| Kosong | Jelaskan belum ada data dalam scope; bedakan dari gagal memuat. |
| Error | Pesan ringkas dan **Coba muat ulang**; pertahankan nilai lama jika masih valid, dengan waktu data yang jelas. |
| Scope terbatas | Hanya tampilkan metrik yang diizinkan; jangan mengungkapkan data di luar scope. |
| Petani tanpa kebun | Satu empty state dan CTA **Daftarkan kebun**, tanpa menyatakan kebun sudah dibuat. |
| Kebun dengan lokasi belum lengkap | Tampilkan badge **Lokasi belum lengkap** dan aksi **Lengkapi data**. Akses operasional mengikuti keputusan produk yang masih terbuka. |
| Dark mode/teks besar | Kontras, hierarki, dan angka tetap terbaca tanpa kehilangan informasi. |

## 7. Visual dan Komponen

- Gunakan arah **Botanical Field Ledger** dan semantic color tokens dari design system yang ada.

| Token | Light | Dark |
|---|---|---|
| `primary` | `#2B593F` | `#8FC09E` |
| `background` | `#F7F6F2` | `#121613` |
| `surface` | `#FFFFFF` | `#191F1B` |
| `surfaceRaised` | `#EFEFE9` | `#212923` |
| `textPrimary` | `#18201A` | `#ECEFE9` |
| `textSecondary` | `#4E5A50` | `#A8B3AA` |
| `divider` | `#E2E4DC` | `#2A332C` |

- Isi web 15–16px sesuai kepadatan; judul dashboard kuat dan singkat.
- Angka pohon, luas, hasil, tanggal menggunakan angka tabular; unit terpisah dan jelas.
- Permukaan sederhana dengan garis halus. Hindari card-inside-card, gradient KPI, bayangan tebal, emoji, dan ikon simbol teks.
- Header accordion dan area kontrol cukup besar untuk diklik; ikon selalu disertai nama aksesibel.

## 8. Aksesibilitas dan Responsivitas

- Target WCAG 2.2 AA: kontras teks normal ≥ 4.5:1, teks besar ≥ 3:1, komponen dan fokus ≥ 3:1.
- Fokus keyboard terlihat. Urutan fokus sidebar mengikuti urutan visual.
- Accordion mempunyai nama aksesibel dan keadaan terbuka/tertutup diumumkan; link aktif menggunakan `aria-current="page"`.
- Pada layar sempit, sidebar menjadi drawer dan dashboard satu kolom; tidak ada scroll horizontal.
- Zoom 200% tidak memotong navigasi kebun, panel cuaca, atau tindakan.
- Status tidak disampaikan dengan warna saja; cuaca menyebutkan satuan/label yang berasal dari API.

## 9. Gerak dan Feedback

- Tidak menggunakan animasi dekoratif atau transisi yang menunda navigasi.
- Buka/tutup accordion berlangsung singkat dan tetap jelas tanpa animasi.
- Hormati `prefers-reduced-motion`; loading menggunakan indikator statis/sederhana.

## 10. Kriteria Penerimaan UX/UI

- Dashboard Petani berisi ringkasan agregat dan kartu kebun; cuaca tidak tampil di sini.
- Dashboard Petani memuat lima metrik; panen berganti unit kg/butir dan revenue tanpa data tampil **Belum tersedia**.
- Kartu kebun di Dashboard Petani dan Kebun memakai tampilan yang sama; tidak menampilkan kode/nomor kebun, luas, atau populasi pohon. Kebun dengan lokasi belum lengkap menonjolkan **Lokasi belum lengkap · Lengkapi data** dan membuka form pelengkapan.
- Form awal **Daftarkan kebun** hanya meminta nama kebun; record langsung dibuat tanpa status Draft. **Lengkapi data** memuat lokasi administratif, Desa kanonik, Blok, dan luas m²; patokan/deskripsi opsional.
- Kebijakan tampilan/akses fitur operasional saat lokasi kebun belum lengkap perlu mengikuti keputusan produk yang masih terbuka.
- Desa kanonik dan Blok dikelompokkan melalui relasi ID. Nama Desa tidak diminta pada pembuatan awal dan tidak boleh dipakai untuk menggabungkan atau mengelompokkan kebun.
- Daftar Desa Admin hanya berisi Desa yang memiliki Blok terpakai oleh kebun; daftar Blok Admin hanya berisi Blok dengan kebun yang tidak dihapus. Katalog nasional tetap tersedia sebagai pencarian pilihan wilayah, tetapi tidak dimuat seluruhnya di dashboard.
- Pencarian daftar operasional dan filter Provinsi/Kabupaten/Kecamatan diproses server-side dan dipaginasi. Jangan memuat semua opsi Desa ke dropdown; gunakan pencarian bertingkat sesuai konteks wilayah.
- Untuk Desa yang mulai digunakan pada **Lengkapi data**, sediakan minimal 30 Blok awal secara lazy/idempoten. Jangan backfill Blok untuk seluruh dataset Indonesia.
- Hanya kebun Aktif yang dapat dipilih pada Pohon, Aktivitas/Perawatan, Panen, QR, dan fitur operasional lainnya.
- Dashboard menyediakan maksimal satu kebun terakhir, aktivitas terbaru dengan nama kebun asal, dan pengingat hanya untuk data belum lengkap yang terverifikasi.
- Bagian Perlu dilengkapi memiliki penanda perhatian berupa ikon, label, dan jumlah jika tersedia; status jelas tanpa warna.
- Memilih kebun membuka Dashboard Kebun dan identitas kebun aktif selalu terlihat.
- Dashboard Kebun memuat Ringkasan & Cuaca, Info Kebun, Pohon, Catatan Kebun, dan Panen.
- Dashboard Kebun menyediakan akses langsung ke Pohon, Aktivitas/Perawatan, dan Panen untuk kebun aktif; konteks kebun tetap terlihat dan tidak diminta ulang saat membuka aktivitas.
- Dashboard Kebun menandai pohon dengan data tanam belum lengkap memakai ikon dan teks serta membuka tindakan pelengkapan yang sesuai.
- Aktivitas/Perawatan memiliki satu titik masuk untuk jenis aktivitas yang tersedia dan form hanya menampilkan field relevan.
- Pilihan sasaran per pohon/per kebun hanya muncul jika didukung jenis aktivitas dan API; pencatatan per kebun tidak menghasilkan catatan duplikat per pohon.
- Filter riwayat dapat dibuka sesuai kebutuhan, menampilkan filter aktif, dan tidak memenuhi tampilan awal.
- Kesalahan form tidak menghapus input; konfirmasi berhasil menyediakan akses ke catatan baru.
- Dashboard Pohon merangkum seluruh pohon Petani; kartu pohon selalu menampilkan kebun asal.
- Ringkasan Pohon memakai agregat seluruh scope, dengan bagian Perlu diperhatikan dan filter Data tanam belum lengkap.
- Form tambah pohon hanya meminta kebun dan varietas; ID hash dibuat otomatis secara internal dan data penanaman dilengkapi kemudian.
- Pohon, pengukuran, QR, catatan, dan panen hanya berisi data kebun aktif dan scope akun.
- Detail pohon menunjukkan kebun asal, pengukuran/riwayat, serta QR sesuai permission.
- Catatan Kebun menyediakan empat jenis catatan dengan form sesuai jenis.
- Produk dipilih dari form aktivitas; tidak ada halaman master produk Petani.
- Panen memiliki sesi/catatan dan laporan yang mengikuti kebun serta periode terpilih.
- Status sinkron personal dapat dilihat; UI hanya menyatakan sinkron aktif jika `sync.access` telah diberikan backend.
- Sidebar stabil, tidak memiliki scroll horizontal, dan navigasi tetap responsif.
- UI aksesibel pada keyboard, screen reader, zoom, light/dark mode, dan layar sempit.

## 11. Hal yang Belum Final

1. Provider/field cuaca dan waktu update mengikuti integrasi API yang tersedia; panel memiliki fallback jika data gagal/tidak tersedia.
2. Periode laporan panen mengikuti kontrak API atau keputusan produk.
3. `sync.access` untuk Petani adalah target produk; runtime saat ini belum mencerminkan pemberian permission tersebut.
4. UI Super Admin belum dibahas dan tidak berubah dalam revisi Petani ini.
5. Verifikasi endpoint, izin server, dan scope kebun diperlukan saat implementasi; spesifikasi UI tidak menggantikan otorisasi backend.

## 12. Revisi Navigasi dan UI Minor

### 12.1 Aksi tambah di dalam halaman

- Jangan tempatkan tombol **Tambah/Buat** di navbar/topbar global.
- Letakkan aksi di header konten halaman terkait, berdekatan dengan judul dan pencarian/filter. Pada mobile, letakkan di area konten setelah judul dan gunakan lebar penuh bila perlu.
- Setelah kebun berhasil dibuat, pertahankan konteks Dashboard Petani; tampilkan toast singkat dan record baru pada daftar kebun. Detail UX pembuatan kebun mengikuti [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](./FARMER_GARDEN_CREATION_FLOW_SPEC.md). Untuk entitas lain, tampilkan konfirmasi dan record baru atau detail hasil pembuatan sesuai alurnya.
- Tombol dalam halaman tidak berfungsi sebagai menu sekunder lintas modul. Sidebar menjadi navigasi lintas halaman.

### 12.2 Sidebar tetap dan posisi scroll

- Sidebar mempunyai shell/area scroll yang stabil dan terpisah dari scroll konten halaman.
- Sidebar tidak dapat digeser atau di-scroll ke kanan/kiri. Tidak ada overflow horizontal global; lebar sidebar stabil dan area konten menyesuaikan viewport.
- Saat route berubah, pertahankan posisi scroll sidebar dan state grup accordion. Jangan remount/reset sidebar saat pengguna memilih item Sistem & Audit.
- Jika link aktif berada di luar viewport sidebar, bawa item ke viewport seperlunya tanpa animasi smooth yang mengganggu.
- Direct link, refresh, Back/Forward, link aktif dan grup induk tetap selaras. Pada layar mobile, drawer menutup setelah navigasi.

### 12.3 Navigasi Petani dan administrasi

- Halaman **Desa**, **Blok**, **Petani**, dan **Varietas Durian** hanya tersedia pada sidebar Super Admin.
- Sidebar Petani menampilkan menu **Kebun** dan tugas Petani yang diperlukan; hilangkan menu administrasi yang tidak diperlukan untuk pekerjaan hariannya.
- Menu tampil berbeda berdasarkan role dan permission. Jangan menampilkan tab/tautan yang menuju halaman admin pada pengalaman Petani.
- Jaga dashboard Petani tetap ringkas: tampilkan kebun dalam scope dan tindakan rutin, hindari kartu metrik berulang.
- Sidebar tidak bergeser ke kiri/kanan saat digunakan, di-scroll, atau saat konten berubah. Tidak ada scroll horizontal pada layout global; lebar sidebar stabil dan konten menyesuaikan.

### 12.4 Kode varietas dan kode pohon

- Tabel varietas dapat memiliki kolom **Kode** dan **Nama Varietas** bila kode varietas memang tersedia. Kode varietas terpisah dari kode wilayah dan tidak menjadi bagian kode tampilan pohon.
- Kode varietas kosong menampilkan **Kode belum tersedia**. UI tidak mengarang kode.
- Kode identifikasi pohon ringkas dapat ditampilkan pada detail pohon dan label QR. Kartu daftar tetap berfokus pada nama pohon bila tersedia, varietas, kebun asal, status, dan konteks; ID hash internal tidak ditampilkan.
- Setiap status pohon memakai semantic color token bersama teks status dan indikator nonwarna. Pemetaan token yang direkomendasikan:

| Status | Token | Label yang terlihat |
|---|---|---|
| `active` | `success` | Aktif |
| `inactive` | `textSecondary` | Nonaktif |
| `unproductive` | `warning` | Tidak produktif |
| `sick` | `error` | Sakit |
| `monitoring` | `info` | Dipantau |
| `dead` | `textSecondary` | Mati |
| `removed` | `textSecondary` | Dikeluarkan |

Gunakan chip netral dan warna teks/indikator yang tidak berlebihan. Label teks selalu tampil agar warna bukan satu-satunya sumber informasi.

### 12.5 Aktivitas/Perawatan Petani

- Ruang kerja `/activities` Petani menampilkan tiga jenis utama: **Penyiraman**, **Pemupukan**, dan **Pruning**.
- Sasaran pencatatan dapat dipilih sebagai **Per pohon** atau **Per kebun**. Pastikan pilihan sasaran terlihat sebelum form rinci dan disertakan pada item histori.
- Per pohon: pilih kebun, lalu satu pohon dari kebun tersebut. Per kebun: simpan satu catatan dengan `garden_id`, tanpa membuat catatan tiruan pada setiap pohon.
- Tampilkan form kontekstual: penyiraman (metode, volume opsional); pemupukan (metode, produk, dosis); pruning (jenis pruning); setiap form memiliki tanggal dan catatan.
- Gunakan panel filter yang rapi untuk kebun, sasaran, rentang tanggal, dan pencarian pohon/kebun. Jenis mengikuti tab; filter memiliki tombol reset dan pagination.
- Histori dan detail pohon tetap menunjukkan hubungan perawatan, pohon, dan kebun secara jelas.
- Jenis penyemprotan, pembungaan, dan perkembangan buah tetap tersedia; perubahan ini tidak menghapus endpoint maupun histori lama.

### 12.6 Panen

- **Panen** berada di Dashboard Kebun dan hanya memuat sesi serta hasil dari kebun aktif.
- Bagian **Sesi & catatan panen** menampilkan daftar sesi, status/periode, hasil terkait sesi, dan aksi membuat sesi atau mencatat hasil sesuai permission.
- Bagian **Laporan** merangkum hasil dalam periode yang dipilih. Filter kebun tidak dapat dilepas dari konteks kebun aktif.
- Hasil per pohon tetap menunjuk ke pohon dan sesi yang benar; cegah duplikasi sesuai aturan bisnis/API.
- Bila belum ada data, tampilkan empty state berbeda dari error. Ekspor hanya ditampilkan bila tersedia dan diizinkan.

### 12.7 Sinkronisasi Petani

- Status sinkronisasi personal dapat ditempatkan di area profil/status akun atau konteks yang tidak mengganggu navigasi kebun.
- `sync.access` adalah permission target bagi Petani untuk bootstrap, push, dan pull data dalam scope akun/kebunnya.
- Status **Menunggu sinkronisasi**, **Sedang menyinkronkan**, **Berhasil**, **Gagal**, dan **Konflik** harus dibedakan dengan label dan arahan yang sesuai kemampuan sistem.
- Tampilkan waktu sinkron terakhir hanya jika tersedia dari server/perangkat; jangan mengklaim keberhasilan sebelum konfirmasi server.
- Log sinkronisasi global, audit, dan fitur administrasi bukan bagian dari UI Petani dalam revisi ini.
- Sampai backend memberikan `sync.access` dan API terkait tersedia, UI harus menampilkan keadaan belum tersedia/izin belum aktif, bukan simulasi sinkronisasi berhasil.

### 12.8 Kriteria UX/UI tambahan

- [ ] Create action berada di konten halaman, bukan di navbar.
- [ ] Sidebar tidak melompat/mereset posisi ketika navigasi.
- [ ] Desa, Blok, Petani, dan Varietas hanya tampak pada navigasi Super Admin; navigasi Petani tidak memuat halaman master.
- [ ] Dashboard Petani menampilkan metrik yang disepakati dan menghindari pengulangan kartu/angka yang tidak membantu.
- [ ] Sidebar tetap pada sumbu horizontal dan halaman global tidak memiliki scroll horizontal.
- [ ] Kode varietas (bila dipakai) terbaca; kode/ID pohon tidak terlihat di UI pohon.
- [ ] Status dapat dibedakan dengan label dan indikator walaupun tanpa warna.
- [ ] Keempat jenis catatan tersedia dari satu tujuan Catatan Kebun dengan form yang sesuai jenis.
- [ ] Panen di dalam Dashboard Kebun memuat sesi/catatan panen dan laporan untuk kebun aktif.
- [ ] Status sync personal mengikuti izin `sync.access`; log global dan administrasi tidak muncul pada UI Petani.
- [ ] Tidak ada tombol lintas-modul sebagai pengganti navigasi sidebar.
