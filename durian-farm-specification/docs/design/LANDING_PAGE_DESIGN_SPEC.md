# Design Spec — Landing Page Durian Farm

- **Status**: `DRAFT` (acuan desain halaman publik & cek QR)
- **Versi**: 2.1
- **Tanggal**: 2026-12-05
- **Produk**: **Durian Farm**
- **Platform**: Website publik responsif, prioritas mobile dan desktop
- **PRD acuan**: [`durian-farm-api/docs/PRD.md`](../../../durian-farm-api/docs/PRD.md)
- **PRD fitur terkait**: [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md)
- **Design system dan aksesibilitas**: [`DESIGN_SPEC.md`](./DESIGN_SPEC.md), [`UI_UX_GUIDELINES.md`](../../../durian-farm-api/docs/UI_UX_GUIDELINES.md)

> Spec ini merancang halaman publik untuk mengenalkan produk dan mengarahkan pengguna ke fungsi yang sudah tercakup PRD. Ia tidak menambahkan kemampuan produk, klaim bisnis, atau kontrak API baru. Registrasi publik mengikuti PRD: akun `petani` dapat mendaftar, lalu melanjutkan pendaftaran kebun dari dashboard. Dokumen ini adalah draft desain; istilah dan fitur final tetap mengikuti PRD yang disepakati.

## 1. Tujuan

Landing page membantu pengunjung memahami dalam beberapa detik apa itu Durian Farm, data apa yang dapat dikelola, dan ke mana harus melanjutkan. Halaman terasa profesional dan dapat dipercaya melalui tipografi yang nyaman dibaca, copy yang faktual, warna tenang, dan hierarki yang jelas.

Landing page adalah pengantar produk dan pintu masuk ke fungsi publik yang tersedia. Aksi utama adalah **Masuk**; **Daftar akun** menjadi aksi sekunder untuk pendaftaran Petani sesuai PRD. Pengunjung juga dapat menuju **Cek informasi pohon** melalui QR.

## 2. Prinsip desain

1. **Tenang dan jelas.** Satu judul utama, satu penjelasan ringkas, satu aksi utama yang mudah ditemukan.
2. **Faktual.** Klaim hanya menjelaskan kemampuan yang tertulis di PRD: pengelolaan kebun/wilayah/pohon, histori aktivitas dan panen, akses sesuai role, aplikasi lapangan offline-first, serta halaman informasi publik QR yang terbatas.
3. **Baca dahulu, dekorasi belakangan.** Hindari latar ramai, teks tipis, blok teks panjang, visual yang bersaing dengan CTA, serta susunan kartu berulang tanpa fungsi.
4. **Gunakan contoh yang nyata.** Screenshot produk hanya boleh memakai antarmuka yang benar-benar ada, data demonstrasi yang jelas bukan data produksi, dan tidak memuat PII. Jangan membuat angka dashboard palsu.
5. **Sederhana bagi pengunjung baru.** Jangan memaksa pengunjung memilih role, membaca tur produk, atau mendaftar sebelum memahami fungsi utama.
6. **Aksesibilitas dan responsivitas sejak awal.** Gunakan semantic HTML, navigasi keyboard, teks yang dapat diperbesar, kontras memadai, dan layout yang tidak mengandalkan hover.

## 3. Struktur halaman

Gunakan satu halaman dengan maksimal empat bagian isi. Hindari navbar bertingkat.

### 3.1 Header

- Wordmark teks **Durian Farm** di kiri; gunakan logo hanya jika identitas merek final tersedia.
- Navigasi singkat: **Fitur**, **Cek QR**. Tautan menggulir ke bagian halaman yang sesuai.
- Aksi teks/tombol **Masuk** di kanan.
- Tampilkan **Daftar akun** sebagai aksi sekunder bila rute registrasi Petani tersedia. Label dan tujuan harus menjelaskan pendaftaran akun; jangan menjanjikan kebun langsung dibuat pada tahap registrasi.
- Header tidak perlu sticky pada desktop. Pada mobile, gunakan header ringkas dengan tombol menu yang aksesibel bila tautan tidak muat; jangan membuat menu hanya dapat digunakan dengan hover.

### 3.2 Hero

**Copy rekomendasi**

- Eyebrow: `Sistem Informasi Perkebunan Durian`
- H1: **Kelola data kebun durian dengan lebih teratur.**
- Deskripsi: `Catat kebun, pohon, perawatan, dan panen dalam satu sistem.`
- Aksi utama: **Masuk**
- Aksi sekunder: **Daftar akun**
- Tautan publik tambahan: **Cek informasi pohon**

Hindari klaim seperti “meningkatkan hasil panen”, “menghemat biaya”, “paling akurat”, “aman 100%”, atau angka produktivitas yang belum dibuktikan PRD. Jangan memakai slogan generik berlapis seperti “masa depan pertanian dimulai hari ini”.

**Komposisi**

- Desktop: layout dua kolom sederhana, copy di kiri dan satu visual produk yang tenang di kanan. Batasi lebar teks agar H1 dan deskripsi mudah dipindai.
- Mobile: copy dan kedua aksi tampil sebelum visual; aksi utama mudah dijangkau. Visual boleh dihilangkan bila membuat halaman terlalu panjang atau sulit dibaca.
- Visual pilihan: satu cuplikan antarmuka produk yang benar-benar tersedia dan sudah dianonimkan, atau satu foto kebun durian yang relevan dengan izin penggunaan yang jelas. Jika belum ada aset yang layak, biarkan ruang hero tetap sederhana. Jangan membuat dashboard rekaan, angka demonstrasi seolah data riil, mockup perangkat 3D, ilustrasi dekoratif, atau ornamen durian yang tidak membantu memahami produk.

### 3.3 Bagian kemampuan produk

Judul: **Data perkebunan dalam satu alur kerja.**

Tampilkan paling banyak tiga baris ringkas atau kolom editorial. Gunakan pemisah tipis dan ruang kosong; jangan membungkus setiap butir dalam kartu berbayang.

| Judul | Copy |
|---|---|
| Kebun dan pohon | Kelola susunan wilayah, data kebun, pohon, varietas, dan pengukuran. |
| Kegiatan dan panen | Simpan riwayat pemeliharaan, perkembangan tanaman, dan hasil panen. |
| Pencatatan lapangan | Catat kegiatan melalui aplikasi mobile; data dapat disimpan saat offline dan disinkronkan ketika koneksi tersedia. |

Jangan mengulang CTA pada tiap baris. Jangan memasukkan IoT operasional, prediksi AI, keuangan, marketplace, atau fitur di luar cakupan PRD.

### 3.4 Bagian publik QR

Judul: **Periksa informasi pohon.**

Deskripsi: `Masukkan kode atau tautan QR untuk melihat informasi pohon yang tersedia bagi publik.`

- Sediakan satu field berlabel **Kode QR pohon atau tautan QR** dan tombol **Cek informasi**.
- Hasil menampilkan informasi yang diizinkan publik saja. Jangan menampilkan data pribadi pemilik, koordinat presisi, ID internal, atau informasi internal.
- Loading: **Memeriksa informasi pohon…**; empty/error: jelaskan QR tidak ditemukan/tidak aktif dan cara memeriksa ulang; jangan menyatakan pohon tidak ada bila hanya lookup gagal.
- Aksi login tidak dicampur ke dalam form QR.

Bagian ini merujuk pada kemampuan halaman QR publik PRD. Jika lookup QR tidak tersedia pada deployment, sembunyikan form dan tampilkan CTA **Masuk** saja; jangan meninggalkan kontrol yang gagal.

### 3.5 Footer

- Teks singkat: **Durian Farm — Sistem Informasi Manajemen Perkebunan Durian.**
- Tampilkan hanya tautan kebijakan, kontak, atau bantuan yang benar-benar tersedia dan disetujui.
- Hindari logo mitra, badge sertifikasi, nomor pengguna, testimoni, dan klaim sosial yang belum diverifikasi.

## 4. Alur pengunjung

```mermaid
flowchart TD
    A[Landing page Durian Farm] --> B[Masuk]
    A --> C[Cek informasi pohon via QR]
    B --> D[Login]
    D --> E[Dashboard sesuai role dan izin]
    C --> F{Hasil lookup}
    F -->|Tersedia| G[Informasi publik pohon]
    F -->|Tidak tersedia| H[Pesan netral dan opsi periksa ulang]
```

Alur **Daftar akun** membuat akun Petani terlebih dahulu. Pendaftaran kebun dilakukan sebagai langkah berikutnya setelah login melalui dashboard sesuai PRD (dimulai dengan nama desa dan nama kebun, kemudian kelengkapan wilayah administratif dan blok diselesaikan melalui alur pelengkapan data). Jangan menyatakan kebun berhasil dibuat saat akun saja yang berhasil dibuat.

## 5. Copywriting dan gaya bahasa

- Bahasa utama: Bahasa Indonesia, lugas, ramah, profesional.
- Gunakan kalimat aktif dan kata kerja konkret: **Masuk**, **Cek informasi**, **Kelola**, **Catat**, **Lihat**.
- Satu pesan menjelaskan satu hal. Hindari jargon teknis seperti API, multi-tenant, delta sync, payload, endpoint, atau RBAC.
- Hindari bahasa hiperbolik, urgensi palsu, slogan abstrak, emoji dekoratif, tanda seru berulang, dan jargon startup.
- Jelaskan keterbatasan secara jujur. Contoh: informasi QR yang ditampilkan terbatas untuk publik; aplikasi mobile menyinkronkan data saat koneksi tersedia.
- Copy tidak menyebut fitur atau hasil yang belum dinyatakan PRD.

## 6. Sistem visual

### 6.1 Warna

Gunakan token semantic dari [`DESIGN_SPEC.md`](./DESIGN_SPEC.md), terutama hijau hutan redup, latar netral hangat, permukaan sederhana, dan warna teks utama/sekunder. Landing page tidak membuat palet baru.

- Light mode: latar terang lembut, permukaan putih/netral, teks gelap jelas, aksen hijau hanya pada aksi dan penanda penting.
- Dark mode: ikuti preferensi sistem dengan pilihan tema yang tersedia di produk; latar charcoal kehijauan dan semantic tokens yang sama. Jangan memakai hitam pekat atau teks abu-abu redup.
- CTA utama harus kontras dan tampak sebagai satu aksi primer. CTA sekunder menggunakan outline atau tampilan teks.
- Setiap teks/komponen mengikuti rasio kontras pada design system dasar dan harus diverifikasi pada kedua tema.

### 6.2 Tipografi dan ruang

- Gunakan tipografi sans-serif dari design system yang sudah tersedia. Jangan menambah font hanya untuk memberi kesan “premium”. Serif boleh dipakai bila sudah menjadi bagian identitas visual yang disetujui; bukan keharusan landing page. Gunakan monospace hanya untuk token QR atau kode yang memang perlu dibaca sebagai data.
- Ukuran isi minimal `16px`; H1 desktop `40–50px` dengan `line-height: 1.12` dan lebar maksimum `18–20ch`; panjang baris deskripsi `52–65ch`.
- Gunakan skala jarak yang konsisten dan ruang kosong untuk memisahkan bagian. Pertahankan panjang baris yang nyaman, kontras teks yang kuat, dan hierarki judul yang jelas.
- Jangan menjadikan kode hierarki, metrik, panel data palsu, atau istilah visual seperti “ledger” sebagai ornamen. Visual harus menunjukkan produk yang tersedia atau membantu pengunjung memahami fungsi halaman.

### 6.3 Foto dan produk visual

- Jika memakai foto, pilih foto kebun durian nyata dengan komposisi tenang dan lisensi/izin yang jelas. Foto tidak boleh memuat informasi lokasi sensitif atau orang tanpa izin.
- Prioritaskan cuplikan produk yang benar-benar tersedia daripada ilustrasi generik. Samarkan nama, nomor telepon, koordinat, token QR, dan data pribadi.
- Gunakan satu visual utama maksimal pada hero. Jangan memakai carousel, video autoplay, lottie, blob gradient, atau kumpulan ikon dekoratif.

## 7. Responsivitas

- **Mobile (≤ 600px):** satu kolom, navigasi ringkas, tombol utama lebar penuh bila membantu target sentuh, QR form vertikal, visual opsional di bawah CTA.
- **Tablet (601–900px):** satu atau dua kolom sesuai ruang; jangan memampatkan copy atau kontrol.
- **Desktop (> 900px):** container terpusat, hero dapat memakai dua kolom bila tersedia visual produk yang relevan; tanpa visual, copy hero menggunakan lebar baca yang nyaman. Bagian kemampuan tetap ringkas, QR form tidak melebar tanpa batas.
- Tidak ada scroll horizontal pada lebar 320px; teks panjang membungkus; zoom browser 200% tidak memotong CTA atau navigasi.
- Hover hanya sebagai tambahan, seluruh kontrol dapat dioperasikan dengan sentuh dan keyboard.

## 8. Aksesibilitas, status, dan gerak

- Ikuti WCAG 2.2 AA serta standar umum pada design system: kontras teks, target sentuh minimal 48 × 48px/dp, fokus keyboard jelas, label form semantik, dan nama aksesibel untuk kontrol ikon.
- Struktur heading berurutan: satu H1, lalu H2 per bagian. Gunakan landmark `header`, `main`, dan `footer`.
- Tautan lompat **Lewati ke konten utama** tersedia untuk keyboard.
- QR input memakai label permanen; error terkait field dan dibacakan screen reader; status loading diumumkan tanpa memindahkan fokus secara tiba-tiba.
- Hindari animasi dekoratif. Transisi jika ada singkat dan non-esensial; hormati `prefers-reduced-motion`. Tidak ada parallax, carousel otomatis, video latar, atau konten bergerak terus.
- Halaman ringan dan tetap dapat digunakan pada koneksi lambat; gambar dioptimasi dan dimuat hanya bila diperlukan.

## 9. SEO dan metadata

- **Title:** `Durian Farm | Pengelolaan Data Perkebunan Durian`
- **Meta description:** `Kelola data kebun, pohon durian, kegiatan perawatan, dan hasil panen melalui Durian Farm.`
- Gunakan canonical dan Open Graph hanya sesuai domain produksi yang telah ditetapkan. Jangan membuat URL produksi atau domain contoh sebagai fakta.
- Gunakan satu favicon/wordmark produk yang konsisten bila aset brand final tersedia.

## 10. Acceptance criteria

- [ ] Pengunjung memahami fungsi Durian Farm dari H1 dan deskripsi tanpa harus menggulir.
- [ ] Nama produk konsisten ditulis **Durian Farm**.
- [ ] Aksi **Masuk** jelas sebagai aksi utama dan **Daftar akun** sebagai aksi sekunder menuju registrasi Petani.
- [ ] Copy pendaftaran membedakan pembuatan akun dari pendaftaran kebun yang dilakukan setelah login.
- [ ] Aksi publik QR mudah ditemukan dan hanya menampilkan data publik yang diizinkan.
- [ ] Copy hanya menyebut fungsi yang didukung PRD dan tidak memakai angka/hasil/klaim yang belum dibuktikan.
- [ ] Halaman maksimal memiliki satu visual dominan dan tidak memakai elemen dekoratif atau animasi berlebihan.
- [ ] Teks nyaman dibaca pada mobile dan desktop, termasuk zoom 200% dan ukuran font besar.
- [ ] Semua kontrol dapat dioperasikan melalui keyboard dan screen reader; fokus terlihat.
- [ ] Light/dark mode memakai semantic tokens yang konsisten dan memenuhi kontras.
- [ ] Empty, loading, dan error state QR menjelaskan status dan tindakan berikutnya dengan jelas.
- [ ] Tidak ada data pribadi atau angka demonstrasi yang disajikan seolah data riil.

## 11. Batas dan penyelarasan dengan PRD

PRD mendukung pengelolaan kebun, pohon, aktivitas, panen, akses sesuai role, aplikasi mobile offline-first, dan QR publik terbatas. PRD belum menetapkan struktur landing page pemasaran, identitas visual brand final, domain produksi, atau klaim bisnis. Karena itu, copy dan komposisi di sini adalah usulan UX yang harus ditinjau saat PRD dan keputusan produk diperbarui. Jangan menyimpulkan manfaat bisnis seperti peningkatan hasil panen tanpa bukti dan persetujuan produk.
