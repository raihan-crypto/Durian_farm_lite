# Design Specification — Sistem Informasi Manajemen Perkebunan Durian

- **Status**: `DRAFT` (rekomendasi UX/UI; acuan desain web & mobile)
- **Versi**: 2.1
- **Tanggal**: 2026-12-05
- **Sumber kebutuhan**: [`PRD.md`](../../../durian-farm-api/docs/PRD.md), [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md), [`UI_UX_GUIDELINES.md`](../../../durian-farm-api/docs/UI_UX_GUIDELINES.md)
- **Sumber domain terverifikasi**: [`BUSINESS_RULES.md`](../business/BUSINESS_RULES.md), [`RBAC_AND_SECURITY_MATRIX.md`](../security/RBAC_AND_SECURITY_MATRIX.md), [`OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md)
- **Target ID/kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md)
- **Platform utama dokumen ini**: Flutter Android untuk Petani; prinsip adaptif juga berlaku pada web Super Admin, web Petani, dan halaman QR publik.

> Dokumen ini menetapkan rancangan pengalaman dan tampilan, bukan perubahan pada database, API, role, permission, atau protokol sinkronisasi. Fitur yang masih berupa rekomendasi harus divalidasi produk sebelum implementasi.

## 1. Tujuan dan hasil UX

Membantu pengguna lapangan mencatat pekerjaan dengan cepat, benar, dan percaya diri meskipun berada di kebun dengan sinyal lemah. Antarmuka harus mengurangi langkah berulang, mencegah salah pilih kebun/pohon, mempertahankan pekerjaan yang belum tersinkron, dan mudah dibaca serta dioperasikan oleh pengguna yang lebih tua atau memiliki keterbatasan penglihatan maupun motorik.

Keberhasilan pengalaman diukur lewat uji tugas dengan pengguna: mereka dapat menemukan kebun/pohon yang ditugaskan, menyimpan satu catatan, memahami status lokal/server, dan melanjutkan setelah gangguan tanpa bantuan berulang. Ambang numerik usability ditetapkan saat rencana riset/uji disepakati; dokumen ini tidak mengarang baseline.

## 2. Pengguna dan prinsip otorisasi

| Pengguna | Kebutuhan utama pada UI | Konteks akses |
|---|---|---|
| `petani` | Mengelola kebun dalam scope akun, mencari pohon, mencatat kegiatan, melihat ringkasan kerja | Web/mobile Petani yang sederhana; menu dan data hanya untuk scope akun |
| `super_admin` | Administrasi wilayah, master data, pengguna, pengawasan, dan laporan | Web administrasi; akses mengikuti permission backend |
| Pengunjung QR | Melihat ringkasan pohon yang diizinkan untuk publik | Halaman publik tanpa navigasi internal atau informasi privat |

UI hanya menyembunyikan atau menampilkan affordance berdasarkan izin yang diketahui. Backend tetap sumber otorisasi. Jangan menyamakan role aplikasi dengan hubungan bisnis petani/pemilik atau penugasan wilayah. Apabila pengguna tidak memiliki akses mobile/offline, jangan memberi kesan bahwa catatan akan dapat disinkronkan; tampilkan status dan jalur bantuan yang jelas.

## 3. Prinsip pengalaman

1. **Satu tugas utama per layar.** Pilih kebun/pohon, lengkapi catatan, tinjau, simpan.
2. **Konteks sekali pilih, dipakai ulang.** Pertahankan kebun aktif selama sesi pencatatan; turunkan daftar blok, kebun, dan pohon dari konteks itu. Selalu tampilkan konteks agar pengguna sadar jika berpindah.
3. **Jangan minta data yang sudah diketahui.** Isi tanggal dengan hari ini sebagai nilai awal yang dapat diubah; gunakan penugasan dan pilihan yang telah dimuat. Jangan meminta ulang identitas pengguna, organisasi, kebun aktif, atau pohon ketika sudah dipilih dan masih relevan.
4. **Progresif, bukan padat.** Tampilkan field yang diperlukan oleh jenis catatan; detail opsional dan foto berada pada bagian yang jelas dan dapat dilewati.
5. **Simpan lokal dengan jujur.** Keberhasilan simpan offline berarti tersimpan di perangkat dan menunggu sinkronisasi, bukan sudah diterima server.
6. **Riwayat tetap terlihat.** Pengukuran dan aktivitas baru menambah histori; jangan mendesain affordance yang mengesankan bahwa nilai lama ditimpa.
7. **Kesalahan dapat dipulihkan.** Pertahankan isian, tunjukkan field bermasalah dan cara memperbaikinya, sediakan coba lagi tanpa input ulang.
8. **Aksesibilitas merupakan default.** Teks, kontrol, fokus, urutan baca, dan status tetap jelas pada ukuran teks besar, dark mode, dan pembaca layar.

## 4. Navigasi dan pola Android

Gunakan navigasi bawah dengan maksimal empat tujuan tingkat atas yang relevan dengan permission, misalnya **Beranda**, **Kebun**, **Catat**, dan **Lainnya**. Item **Catat** dapat membuka daftar tindakan; jangan membuat menu terpisah untuk setiap jenis aktivitas. **Sinkronisasi** dan **Profil** dapat ditempatkan di **Lainnya**, dengan indikator antrean yang terlihat persisten di Beranda.

- **Beranda**: konteks kebun/penugasan aktif, tindakan utama “Catat aktivitas”, ringkasan antrean sinkronisasi, dan pekerjaan terbaru yang terbatas.
- **Kebun**: daftar kebun/area yang memang dapat diakses; pencarian dan pilihan kebun membuka daftar pohon.
- **Catat**: pilih satu jenis catatan (Pengukuran, Pemupukan, Penyemprotan, Pembungaan, Perkembangan buah, Panen) lalu jalankan alur sesuai bagian 5.
- **Lainnya**: sinkronisasi, profil, bantuan, dan keluar sesuai implementasi.

Pola Android: app bar dengan judul dan aksi kontekstual, tombol kembali sistem mempertahankan isian, bottom navigation hanya pada tujuan utama, bottom sheet untuk pilihan singkat, layar penuh untuk formulir, dan dialog hanya untuk konfirmasi tindakan yang berdampak. Jangan mengandalkan gesture tersembunyi; semua tindakan penting harus memiliki kontrol yang terlihat.

### 4.1 Registrasi Petani dan penyelesaian data kebun

PRD fitur [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md) mengubah urutan onboarding. Form registrasi membuat akun tanpa meminta desa atau blok. Pemilihan wilayah dan pendaftaran kebun dilanjutkan dari dashboard setelah akun berhasil dibuat.

`Daftar akun Petani → sukses membuat akun → Dashboard Petani: Daftarkan kebun → masukkan Nama Kebun saja → Buat kebun → Lokasi belum lengkap → Lengkapi data → pilih wilayah kanonik, Blok, isi luas m² → simpan`.

- **Form akun** hanya meminta data yang wajib untuk membuat akun sesuai form registrasi. Jangan meminta desa, blok, detail pohon, luas kebun, atau mengulang data owner di tahap ini.
- **Sukses akun** dan **sukses pendaftaran kebun** adalah keadaan berbeda. Setelah akun sukses, bawa pengguna ke dashboard dengan pesan singkat dan satu CTA **Daftarkan kebun**. Jangan menyebut kebun berhasil dibuat sebelum server mengonfirmasi pembuatan kebun.
- **Form awal kebun** hanya meminta Nama Kebun dan langsung mencatat kebun tanpa status Draft atau teks nama Desa sementara. **Lengkapi data** menetapkan wilayah kanonik, Blok, dan luas m². Dashboard menandai lokasi belum lengkap; kebijakan penggunaan fitur operasional sebelum lengkap masih perlu diputuskan. Kode/nomor Blok dan Kebun tidak diminta atau ditampilkan. Kode identifikasi pohon dibuat otomatis dan dapat dilihat pada detail/label QR, bukan diisi pengguna.
- Gunakan kembali pengingat **Perlu dilengkapi** dan modal **Lengkapi Data Kebun** yang sudah tersedia pada dashboard/detail Petani (yang saat ini melayani pelengkapan luas `m²` dan patokan/deskripsi) untuk menyelesaikan Provinsi, Kabupaten/Kota, Kecamatan, Desa, dan Blok tanpa membuat alur pelengkapan kedua.
- Luas kebun diinput, disimpan, dan ditampilkan dalam meter persegi (`m²`). Form kebun tidak meminta longitude atau latitude pada versi ini.
- Beri progres tekstual saat form multi-langkah, misalnya **Langkah 1 dari 2 — Lokasi** dan **Langkah 2 dari 2 — Nama kebun**. Pertahankan isian saat kembali/validasi gagal. Jangan menambah layar tinjau terpisah bila ringkasan dapat ditampilkan pada layar simpan.
- Jika akun berhasil dibuat tetapi kebun belum didaftarkan, dashboard mempertahankan status **Kebun belum didaftarkan** dan menyediakan CTA yang sama saat pengguna kembali. Kebun yang sudah dibuat sebelum wilayah lengkap ditampilkan sebagai **Lokasi belum lengkap**.
- Runtime saat ini mewajibkan `block_id` untuk kebun. Skema/API target harus mendukung kebun tersimpan sebelum Blok dilengkapi; bentuk penyimpanan sementara ditentukan pada [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md) sebelum implementasi.

### 4.2 Daftar “Kebun Saya” dan pencarian

Daftar hanya menampilkan kebun yang boleh diakses oleh pengguna berdasarkan role, permission, organisasi, dan hubungan kepemilikan/penugasan yang aktif. Filter tampilan bukan pengganti pembatasan akses backend.

- **Desktop:** UI Super Admin menampilkan tabel administrasi sesuai permission. UI Petani menampilkan nama kebun, konteks Desa/Blok bila tersedia, status lokasi, dan aksi. Kode/nomor kebun, luas, serta populasi pohon tidak ditampilkan pada kartu.
- **Mobile:** pencarian satu baris lebar penuh di atas daftar kartu. Tiap kartu Petani menampilkan nama kebun, Desa/Blok bila tersedia, dan penanda **Lokasi belum lengkap** bila berlaku. Seluruh kartu membuka detail. Aksi ubah/hapus berada pada menu aksi berlabel, bukan ikon kecil tanpa keterangan.
- Gunakan label **Cari kebun**, placeholder contoh “Nama kebun atau lokasi”, tombol hapus kata kunci yang aksesibel, hasil pencarian setelah jeda input singkat, dan indikator loading ringan. Jangan menghilangkan hasil lama sebelum status loading/hasil baru jelas.
- Lokasi dapat dipersempit dengan filter desa/blok yang opsional. Pada ponsel letakkan filter sekunder dalam panel **Filter** yang bisa dibuka; jangan menampilkan beberapa dropdown padat di samping kolom pencarian.
- Hasil kosong membedakan **Belum ada kebun** dari **Tidak ada kebun yang cocok**. Pada hasil kosong karena pencarian/filter, sediakan **Hapus pencarian/filter**. Jangan menyarankan buat kebun jika pengguna tidak berizin.
- Pencarian menerima Enter/submit pada desktop dan bekerja dengan keyboard Android; ikon pencarian saja tidak menjadi satu-satunya label. Hasil tetap dibatasi scope akun.

### 4.3 Detail kebun, perubahan, dan penghapusan

Halaman detail menampilkan data inti kebun di bagian atas: nama, luas, desa, blok, dan pemilik aktif. Bagian **Pohon** menampilkan jumlah total, jumlah aktif/nonaktif, varietas yang tercatat, lalu daftar pohon dengan umur/status/varietas per pohon. Umur dihitung menurut data pohon yang tersedia; data kosong ditulis **Belum tersedia**. Status selain `active` tidak boleh disamarkan di detail—gunakan label status aktual.

- **Ubah kebun:** sediakan aksi **Ubah** bagi user yang memiliki izin. Form memuat nilai saat ini, hanya meminta perubahan yang diinginkan, dan menyimpan dengan satu aksi utama. Tampilkan error dekat field dan pertahankan nilai.
- **Tambah data:** tombol tambah berada pada konteks yang tepat: **Tambah kebun** untuk menambah kebun lain, atau **Tambah pohon** pada bagian pohon bila izin/fitur pohon tersedia. Jangan mencampur form kebun dan form pohon.
- **Kelola pohon:** pada detail pohon, aksi **Ubah** dan **Hapus** mengikuti permission pohon. Jika pohon memiliki riwayat pengukuran, perawatan, atau panen, jelaskan bahwa pohon tidak dapat dihapus dan arahkan pengguna untuk mengubah statusnya. Riwayat tidak boleh dihapus bersama data pohon.
- **Hapus kebun:** tempatkan **Hapus kebun** pada menu aksi sekunder. Tampilkan dialog konfirmasi hanya ketika pengguna memilih hapus, sebutkan nama kebun dan dampaknya. Ikuti server: kebun yang memiliki pohon terdaftar tidak dapat dihapus. Jangan hapus pohon otomatis.
- Setelah aksi berhasil, tampilkan status yang jelas dan perbarui daftar/detail. Jika akses ditolak atau data berubah di server, jelaskan tanpa menampilkan data yang tidak berhak dilihat.

Prinsip form tetap **mudah dimengerti dan diselesaikan**, **progres terlihat**, **progres bermakna**, **keberhasilan jelas**, dan **singkat**: akun dan kebun menjadi tugas berurutan; progres akun tidak disalahartikan sebagai kebun selesai; lokasi hanya dimasukkan di dashboard; daftar merangkum informasi dan detail memuat rincian; tindakan berisiko hanya dikonfirmasi saat dipilih.

## 5. Alur tugas mobile

### 5.1 Membuka aplikasi dan menentukan konteks

`Login → Beranda → pilih/konfirmasi kebun yang ditugaskan → lihat pohon atau mulai catatan`.

Jika hanya ada satu konteks yang sah, pilih otomatis dan tampilkan nama kebun sebagai chip/konteks tetap; jangan memaksa layar pemilihan kosong. Jika beberapa kebun tersedia, pengguna memilih sekali dan pilihan dipertahankan selama tugas. Pengguna dapat mengganti konteks lewat kontrol yang jelas; sebelum mengganti saat ada draft, tawarkan **Simpan draft**, **Lanjutkan tanpa mengganti**, atau **Buang draft**. Jangan mengubah cakupan kebun diam-diam.

### 5.2 Mencatat pengukuran pohon

`Pilih kebun (jika belum ada) → cari/pilih pohon → isi ukuran yang diukur → tinjau → simpan`.

- Tampilkan identitas pohon dan kebun sebelum pengisian. QR scan menjadi jalan pintas opsional untuk memilih pohon, bukan kewajiban.
- Tampilkan diameter batang, tinggi, dan lebar tajuk dengan satuan yang terlihat. Minta setidaknya satu ukuran sesuai validasi domain; setiap ukuran yang tidak diukur boleh kosong.
- Tanggal pengukuran berawal hari ini; petugas berasal dari sesi pengguna bila tersedia.
- Catatan dan foto opsional berada di bagian tambahan yang tertutup secara default.
- Setelah simpan, tampilkan “Tersimpan di perangkat — menunggu sinkronisasi” atau status server yang benar, dan tautkan ke histori pengukuran. Jangan menawarkan edit yang menghapus rekaman terdahulu.

### 5.3 Mencatat aktivitas kebun

`Catat → pilih jenis aktivitas → konfirmasi cakupan → isi rincian khusus → tinjau → simpan`.

- Pilihan jenis: pemupukan, penyemprotan, pembungaan, atau perkembangan buah. Gunakan satu form dasar konsisten dan hanya tampilkan rincian relevan untuk jenis tersebut.
- Pilih cakupan pohon/kebun sesuai aturan dan data yang tersedia. Jangan menganggap satu cakupan berlaku untuk jenis yang belum diverifikasi.
- Pemupukan/penyemprotan dapat memuat beberapa produk; tombol **Tambah produk** menambahkan baris tanpa mengulang tanggal, kebun, petugas, atau catatan umum.
- Foto opsional: gunakan preview, **Ambil ulang**, dan progress/status upload. Jika offline, simpan lokal dan jelaskan bahwa foto masih menunggu unggah.
- Simpan sebagai rekaman histori baru. Hindari pertanyaan konfirmasi tambahan jika seluruh field valid dan tindakan tidak destruktif.

### 5.4 Mencatat panen

`Panen → pilih musim aktif → pilih sesi/kebun → pilih pohon → isi jumlah buah dan berat total → tinjau → simpan`.

- Prefill musim/sesi/kebun jika hanya ada satu pilihan yang valid; tetap tampilkan pilihan aktif agar mudah diverifikasi.
- Jumlah buah dan berat total memiliki label serta satuan eksplisit. Detail grade hanya tampil bila diaktifkan/tersedia; jangan mengharuskan pengguna mengisi grade opsional.
- Cegah pengiriman ganda yang tidak disengaja dengan status progres saat submit dan hasil idempotent yang mudah dimengerti. Validasi konsistensi sesi, kebun, dan pohon; tunjukkan konflik dengan data server dan instruksi penyelesaian.

### 5.5 Scan QR dan pencarian pohon

Sediakan dua cara setara: scan QR atau cari dari daftar. Minta izin kamera tepat saat pengguna memilih scan, jelaskan alasan, dan sediakan pencarian manual jika ditolak, kamera gagal, atau QR tidak terbaca. Halaman QR publik hanya menampilkan whitelist informasi; layar petugas dapat membuka fungsi internal hanya sesudah autentikasi dan pemeriksaan izin.

### 5.6 Sinkronisasi offline

Gunakan status item yang terlihat dan konsisten: **Menunggu sinkronisasi**, **Tersinkron**, **Gagal**, **Konflik**. Sertakan ikon dan teks, bukan warna saja. Tampilkan hitungan antrean dan waktu sinkronisasi terakhir bila tersedia.

- Lakukan sync di latar saat koneksi tersedia dan sediakan tombol **Sinkronkan sekarang** sebagai tindakan eksplisit.
- Tampilkan hasil per item: berhasil, duplikat yang aman, gagal yang dapat dicoba ulang, atau konflik. Satu kegagalan tidak boleh menyembunyikan item lain yang berhasil.
- Retry mempertahankan ID transaksi/idempotency dan data lokal; jangan meminta pengguna membuat ulang catatan.
- Konflik menampilkan ringkasan versi server dan lokal serta langkah yang memang didukung aplikasi. Jangan menawarkan “timpa server” jika kebijakan resolusi belum ditentukan.
- Hindari spinner penuh layar untuk proses latar; aplikasi tetap dapat digunakan. Beri progress yang dapat dipahami untuk unggah foto.
- Jangan menjanjikan sinkronisasi untuk role yang tidak memiliki `sync.access`.

## 6. Form, bahasa, dan pencegahan input berulang

- Satu kolom per baris pada ponsel; label selalu di atas field dan tetap terlihat saat field diisi. Placeholder hanya contoh, bukan pengganti label.
- Tandai wajib secara tekstual, misalnya **Wajib**; tandai opsional seperlunya. Jangan menandai semua field dengan simbol yang tidak dijelaskan.
- Gunakan keyboard numerik untuk jumlah/ukuran; tampilkan satuan di label atau suffix yang tidak ikut tersimpan sebagai angka.
- Gunakan pilihan dengan pencarian untuk daftar panjang dan nama yang deskriptif, bukan kode internal saja. Pengecualian wilayah: pilihan Desa Petani menampilkan/mencari nama saja setelah parent dipilih; Kode Referensi ditampilkan pada tabel Katalog Referensi Admin sesuai [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md), bukan sebagai label pemilih.
- Validasi dekat field, setelah pengguna selesai mengisi atau saat submit; ringkas masalah di bagian atas bila ada lebih dari satu. Fokuskan ke kesalahan pertama tanpa menghapus input lain.
- Pertahankan draft ketika aplikasi berpindah latar, jaringan putus, validasi gagal, atau foto gagal.
- Jangan menanyakan ulang data yang sudah dapat diturunkan dari konteks. Tampilkan ringkasan konteks sebelum simpan sebagai pemeriksaan, bukan sebagai langkah form tambahan.
- Copy utama memakai Bahasa Indonesia lugas, istilah konsisten, tanggal lokal `dd MMM yyyy` dan angka dengan pemisah lokal. Hindari singkatan teknis seperti UUID, delta, payload, atau idempotency di UI pengguna.

## 7. Sistem visual dan token (Botanical Field Ledger — Anti-AI-Slop)

Arah visual mengusung **buku catatan kebun & instrumen agronomi modern (*Botanical Field Ledger*)**: hangat seperti kertas alami di mode terang, redup seperti arang dedaunan di mode gelap, berfokus pada keterbacaan angka dan struktur wilayah, serta bebas dari klise template dashboard AI.

**Aturan tegas Anti-AI-Slop pada Web & Mobile:**
1. **Tanpa *card-inside-card* (*card soup*):** Jangan membungkus kotak abu-abu berbingkai di dalam kartu berbingkai. Gunakan garis pemisah tipis (*hairline ledger*, `1px solid divider`) dan ruang bernapas untuk mengelompokkan atribut di dalam satu permukaan.
2. **Tanpa aksen garis warna dekoratif di atas kartu (`border-top: 3px`):** Metrik utama disajikan dalam satu **Strip Ledger Terpadu** yang dipisahkan *hairline* vertikal/horizontal, bukan deretan kotak kecil bergaris atas warna-warni.
3. **Tanpa simbol ASCII/emoji pengganti ikon (`«`, `»`, `⌂`, `☰`, kotak inisial generik):** Gunakan ikon vektor garis bersih (`1.5px stroke`) yang tenang dan bermakna, serta wordmark tipografi yang proporsional.
4. **Tanpa tombol destruktif merah mencolok di topbar global:** Aksi keluar akun ditempatkan tenang bersama identitas pengguna di bagian bawah sidebar (atau menu akun), sehingga topbar fokus pada *breadcrumb*, pengatur tema, dan satu aksi kontekstual halaman.

### 7.1 Palet referensi (WCAG 2.2 AA Terverifikasi)

Nilai berikut digunakan lintas web dan mobile dengan kontras teks utama `>= 11:1`, teks sekunder `>= 5.2:1`, dan batas kontrol interaktif `>= 3:1`.

| Token | Light | Dark | Penggunaan |
|---|---|---|---|
| `primary` | `#2B593F` | `#8FC09E` | Aksi utama, tautan aktif, indikator fokus |
| `primaryHover` | `#204530` | `#A7D1B4` | State hover/aktif tombol utama |
| `onPrimary` | `#FFFFFF` | `#102819` | Teks/ikon di atas tombol utama |
| `primarySubtle` | `#E6EFE9` | `#1E2D23` | Sorotan navigasi aktif & chip lembut |
| `background` | `#F7F6F2` | `#121613` | Latar dasar kertas hangat / charcoal hutan |
| `surface` | `#FFFFFF` | `#191F1B` | Lembar kerja utama, tabel, dan dialog |
| `surfaceRaised` | `#EFEFE9` | `#212923` | Header tabel lembut, kontrol sekunder, filter |
| `textPrimary` | `#18201A` | `#ECEFE9` | Teks utama dan angka metrik |
| `textSecondary` | `#4E5A50` | `#A8B3AA` | Label sekunder, metadata, keterangan |
| `outline` | `#727E74` | `#869489` | Batas input form & fokus sekunder (`>= 3:1`) |
| `divider` | `#E2E4DC` | `#2A332C` | Garis *hairline* pemisah baris dan ledger |
| `success` | `#285E3B` | `#92C9A4` | Status aktif/sehat, selalu dengan ikon + label |
| `warning` | `#785312` | `#E5C478` | Status pemantauan/tunggu, selalu dengan ikon + label |
| `error` | `#9E362F` | `#F29E95` | Kesalahan/bahaya, selalu dengan ikon + label |
| `info` | `#2C5875` | `#98C4E0` | Informasi netral, selalu dengan ikon + label |

### 7.2 Dark mode

- Ikuti **Sistem** sebagai pilihan awal; pengaturan tema menawarkan **Sistem**, **Terang**, **Gelap** dan menyimpan pilihan pengguna.
- Pemetaan warna memakai semantic tokens di atas. Latar memakai charcoal hutan `#121613`, bukan hitam `#000000`.
- Kurangi bayangan di mode gelap; mengandalkan pemisahan `background` (`#121613`), `surface` (`#191F1B`), dan `divider` (`#2A332C`).
- Foto dokumentasi tidak diberi filter gelap. QR hitam-putih mempertahankan quiet zone putih murni agar pemindaian selalu akurat.

### 7.3 Tipografi, angka tabular, jarak, dan ergonomi adaptif pointer

- **Tipografi Web:** Gunakan sans-serif humanis yang jernih (`'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif`) dipadukan aksen serif editorial (`'Newsreader', Georgia, serif`) secara selektif hanya pada judul utama halaman publik/ringkasan agar terasa hangat dan manusiawi, serta monospace (`'JetBrains Mono', ui-monospace, monospace`) untuk kode wilayah, NIK pohon, dan log teknis. Pada Android gunakan Roboto/system sans.
- **Angka Tabular Wajib:** Seluruh metrik KPI, berat panen (`kg`), luas (`Ha`), jumlah buah/pohon, tanggal tabel, dan kode memakai `font-variant-numeric: tabular-nums` agar sejajar vertikal saat dipindai.
- **Ergonomi Adaptif Pointer (*Pointer-Adaptive Sizing*):**
  - **Desktop (`pointer: fine`):** Tinggi kontrol standar `38–40px` (`padding: 8px 14px`, ukuran teks kontrol `14px / 0.875rem`, isi bacaan `15–16px`) agar bilah alat, filter, dan tabel padat informasi tetap tenang, presisi, dan tidak terasa seperti balok raksasa.
  - **Layar Sentuh & Mobile (`pointer: coarse` / lebar `<= 820px`):** Seluruh kontrol interaktif otomatis membesar ke minimum **48 × 48 px/dp** dengan teks input minimal `16px` (mencegah auto-zoom iOS/Android).
- **Bentuk & Hierarki:** Radius halus (`6px` kontrol/input, `10px` lembar kerja/modal); bayangan sangat tipis hanya pada elemen melayang (modal/drawer); pemisahan utama menggunakan ruang kosong (`16/24/32/48px`) dan *hairline* `1px`.

## 8. Ukuran kontrol dan aksesibilitas

Target Android: WCAG 2.2 AA untuk konten dan interaksi yang relevan, ditambah panduan aksesibilitas Android/Material.

- Target sentuh minimum **48 × 48 dp**, dengan jarak yang cukup agar tidak terjadi salah tekan; jangan menempatkan aksi berbahaya berdempetan dengan aksi utama.
- Kontras teks normal minimal **4.5:1**, teks besar minimal **3:1**; komponen visual penting dan indikator fokus minimal **3:1** terhadap warna sekitar. Ukur pada kedua tema.
- Jangan menyampaikan status hanya dengan warna atau ikon; sertakan teks seperti **Gagal**, **Menunggu sinkronisasi**.
- Label semantik, hint, nilai, dan state controls tersedia bagi TalkBack. Urutan fokus mengikuti urutan visual; ikon aksi memiliki nama aksesibel.
- Mendukung orientasi potret, ukuran teks besar, kontras tinggi sistem bila tersedia, navigasi keyboard/switch, dan area aman layar.
- Jangan memakai teks semua kapital, teks tipis, informasi penting di dalam gambar, atau instruksi yang hanya berbasis warna/posisi.
- Pesan timeout, lokasi, kamera, dan offline menggunakan bahasa sederhana serta opsi pemulihan.

## 9. Komponen dan keadaan antarmuka

Setiap komponen perlu dirancang untuk light/dark, ukuran font besar, loading, kosong, gagal, disabled, dan fokus bila relevan.

| Komponen | Perilaku wajib |
|---|---|
| Tombol utama | Satu aksi primer per layar; label kata kerja jelas; state proses mencegah submit berulang |
| Field | Label persisten, nilai tidak hilang, error terkait field, fokus terlihat |
| Pilihan kebun/pohon | Nama terbaca, konteks/hierarki jelas, pencarian untuk daftar panjang, tanpa duplikasi pilihan |
| Kartu aktivitas | Jenis, tanggal, kebun/pohon, dan status; buka detail untuk informasi panjang |
| Banner sync | Ringkasan antrean + aksi relevan; tidak menutupi konten atau berulang sebagai dialog |
| Empty state | Jelaskan kenapa kosong dan satu langkah yang dapat dilakukan; bedakan belum ada data dengan belum tersinkron |
| Error state | Jelaskan dampak, apakah data tersimpan lokal, dan langkah retry/bantuan |
| Konfirmasi | Hanya untuk buang draft, hapus/tindakan berisiko, atau perubahan konteks yang memengaruhi input; jelaskan akibat |
| Snackbar/toast | Umpan balik singkat untuk aksi ringan; bukan satu-satunya tempat error penting atau status sync |

## 10. Gerak dan umpan balik

Animasi dekoratif tidak diperlukan. Gunakan transisi singkat dan konsisten sekitar 150–250 ms untuk perpindahan/feedback kecil; hindari parallax, auto-carousel, animasi berulang, zoom agresif, dan animasi yang menghambat pencatatan. Hormati pengaturan **Remove animations** / pengurangan gerakan jika tersedia. State loading memakai indikator statis atau progress yang sederhana, dengan label untuk proses panjang.

## 11. Tata letak web dan QR publik

Web admin mengikuti prinsip yang sama dengan density sesuai layar besar: sidebar berkelompok, breadcrumb, filter yang dapat dibaca, tabel dengan kolom penting, pagination, dan detail di halaman khusus. Dashboard memuat 4–6 metrik relevan sesuai role, aktivitas terbaru terbatas, dan filter yang tidak berulang tanpa alasan. Jangan menampilkan data di luar scope izin. Untuk halaman publik produk, gunakan [`LANDING_PAGE_DESIGN_SPEC.md`](./LANDING_PAGE_DESIGN_SPEC.md).

Halaman QR publik sederhana, ramah ponsel, tanpa menu admin, data kontak pribadi, koordinat, UUID internal, atau informasi di luar whitelist publik yang telah terverifikasi. Berikan keadaan QR tidak aktif/tidak tersedia dengan penjelasan netral dan tanpa kebocoran data.

## 12. Kriteria penerimaan UX/UI

- Pengguna tidak perlu memilih ulang kebun/pohon di dalam satu tugas bila konteks belum berubah.
- Form hanya meminta data yang relevan; data opsional ditandai dan dapat dilewati.
- Semua field tetap ada setelah validasi gagal atau koneksi terputus.
- Offline save dan server sync dibedakan dengan jelas; foto memiliki status terpisah bila unggahnya tertunda.
- Konflik/gagal dapat dipahami dan dicoba pulih tanpa membuat ulang transaksi.
- Semua kontrol utama dapat digunakan satu tangan dengan target minimal 48 × 48 dp.
- Teks, elemen visual, dan fokus memenuhi rasio kontras pada light dan dark mode.
- Alur utama dapat diselesaikan menggunakan TalkBack dan ukuran teks 200% tanpa informasi/tombol terpotong.
- Tema mengikuti sistem secara default, dapat dipaksa terang/gelap, dan diterapkan konsisten ke seluruh layar.
- Tidak ada animasi berulang atau transisi yang memperlambat alur lapangan.
- UI tidak membuka akses yang tidak dimiliki pengguna dan tidak menampilkan informasi publik di luar whitelist.
- Form registrasi akun tidak memuat desa/blok; setelah sukses, dashboard memberikan CTA **Daftarkan kebun**.
- Kebun baru tidak tersimpan sebelum desa dan blok valid dipilih pada dashboard; blok mengikuti desa yang dipilih.
- Status selesai registrasi akun dibedakan dari status selesai mendaftarkan kebun.
- Indikator progres pendaftaran kebun menyebut tahap dan jumlah langkah; tahap tidak ditandai selesai sebelum validasi berhasil.
- Setelah pembuatan kebun dikonfirmasi server, tampilkan notifikasi singkat dan tetap di dashboard. Jangan tampilkan layar sukses terpisah atau tombol **Nanti saja**; kartu kebun menjadi akses untuk membuka **Lengkapi data**.
- Daftar “Kebun Saya” hanya berisi kebun sesuai scope akun; search/filter tidak dapat memperluas akses.
- Daftar desktop tetap dapat dipindai; pada mobile pencarian lebar penuh dan kartu kebun menampilkan ringkasan inti.
- Detail kebun menampilkan luas m², patokan/deskripsi lokasi, owner aktif, jumlah pohon, status, umur, dan varietas sesuai data yang tersedia.
- Owner bersama yang memiliki relasi kepemilikan aktif dapat melihat kebun bersama itu; owner tanpa relasi tidak dapat melihatnya.
- Tindakan tambah/ubah/hapus kebun dan pohon hanya muncul sesuai izin; penghapusan kebun dengan pohon, atau pohon dengan histori, ditolak dengan penjelasan dan opsi aman.

## 13. Traceability dan batas spesifikasi

| Keputusan desain | Dasar |
|---|---|
| Alur lapangan offline-first, status antrean, retry dan konflik | PRD bagian 6.8; [`OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md) |
| Pemisahan petani/pemilik dari role dan scope wilayah | [`BUSINESS_RULES.md`](../business/BUSINESS_RULES.md); [`RBAC_AND_SECURITY_MATRIX.md`](../security/RBAC_AND_SECURITY_MATRIX.md) |
| Pengukuran/aktivitas sebagai histori append-only dan validasi minimal pengukuran | [`BUSINESS_RULES.md`](../business/BUSINESS_RULES.md) |
| Privasi halaman QR | [`BUSINESS_RULES.md`](../business/BUSINESS_RULES.md), bagian QR publik |
| Hierarki UI dan pedoman umum yang sudah ada | [`UI_UX_GUIDELINES.md`](../../../durian-farm-api/docs/UI_UX_GUIDELINES.md) |
| Palet, navigasi, ukuran type, gerak, dan rekomendasi tema | Usulan desain dokumen ini; perlu tinjauan produk dan aksesibilitas sebelum implementasi |
| Registrasi akun owner tanpa lokasi; lokasi kebun dilengkapi di dashboard, daftar dan detail kebun | [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md), usulan DRAFT; memerlukan perubahan API/backend |

Hal yang belum ditetapkan oleh PRD—termasuk resolusi konflik pada tingkat bisnis, batas retensi draft, permission final per layar, serta kebijakan akses mobile pemilik—tidak diputuskan oleh spec ini. Rincian perubahan account-first, agregasi data daftar kebun, dan pencarian lintas lokasi dirinci sebagai dependensi di PRD fitur dan harus diselesaikan sebelum implementasi. UI harus mengikuti kemampuan yang tersedia dan meminta keputusan produk sebelum menjanjikan tindakan baru.
