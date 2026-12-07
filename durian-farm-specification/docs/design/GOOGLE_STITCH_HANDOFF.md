# Durian Farm — Google Stitch Product Handoff

- **Tujuan**: memberi konteks produk dan inventaris layar kepada Google Stitch untuk redesign UI.
- **Tanggal**: 2026-11-26.
- **Status**: ringkasan kerja; kebutuhan produk tetap mengikuti PRD dan permission server.
- **Instruksi visual khusus**: akan ditambahkan setelah referensi desain dipilih. Dokumen ini belum menetapkan arah visual baru di luar Design Spec yang sudah ada.

## 1. Dokumen sumber yang disarankan

Dokumen ini merangkum kebutuhan agar Stitch tidak perlu membaca seluruh spesifikasi panjang terlebih dahulu. Jika Stitch dapat menerima beberapa file konteks, berikan:

1. **Dokumen ini** — ringkasan produk dan fitur per halaman.
2. [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md) — acuan utama UX dan pola layar lintas modul.
3. [`DESIGN_SPEC.md`](./DESIGN_SPEC.md) — token visual, dark mode, keterbacaan, aksesibilitas, dan pola Android.
4. [`PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md) — kebutuhan produk lintas modul.

Tambahkan [`LANDING_PAGE_DESIGN_SPEC.md`](./LANDING_PAGE_DESIGN_SPEC.md) bila halaman publik/landing yang akan didesain. Untuk Kebun dan Wilayah yang lebih rinci, tambahkan [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md).

PRD dan Design Spec saat ini berstatus draft. Jika ada kebutuhan yang belum pasti atau bertentangan, tandai sebagai pertanyaan untuk pemilik produk; jangan menyelesaikannya dengan menambah atau mengubah fitur di mockup.

Tidak perlu mengirim screenshot satu per satu. Daftar di bawah ini disusun dari route, menu, modul UI yang tersedia, dan PRD. Jika Stitch membutuhkan visual kondisi sekarang, satu screenshot gabungan atau satu layar utama per platform sudah cukup sebagai referensi awal; screenshot tambahan bisa diberikan hanya untuk area yang perlu diperbaiki.

## 2. Ringkasan produk untuk Stitch

**Durian Farm** adalah sistem informasi manajemen perkebunan durian. Produk membantu pemilik/pengelola, petugas lapangan, pemerintah desa, dan administrator melihat data sesuai peran serta scope mereka.

Sistem mengelola hierarki **Desa → Blok → Kebun → Pohon**, hubungan kepemilikan dan penugasan, varietas, pengukuran pohon, aktivitas perawatan, panen, QR pohon, laporan, pengguna/permission, audit, cuaca, dan data perangkat IoT. Aplikasi Android digunakan untuk pekerjaan lapangan dan mendukung pencatatan offline serta sinkronisasi saat jaringan tersedia. Web digunakan untuk administrasi dan pemantauan.

UI harus membantu pengguna menemukan data dan menyelesaikan tugas dengan langkah sesedikit mungkin. Desain boleh memperbarui layout, tipografi, komponen, hierarki informasi, dan navigasi; desain tidak boleh mengubah kebutuhan produk, data, role, permission, atau aturan bisnis.

## 3. Pengguna dan aturan akses

| Pengguna | Kebutuhan utama | Batas tampilan |
|---|---|---|
| Pemilik kebun / `petani` | Melihat dan mengelola kebun terkait, pohon, aktivitas, dan hasil sesuai izin | Hanya kebun dengan hubungan kepemilikan yang sah dan aktif. |
| `tenaga_kerja` | Membuka penugasan, mencari pohon, mencatat pengukuran/aktivitas/panen, bekerja offline | Hanya kebun/blok yang ditugaskan. Navigasi mobile diutamakan. |
| `pemerintah_desa` | Melihat wilayah desa dan mengajukan perubahan blok | Tidak menampilkan tindakan persetujuan admin. |
| `admin` | Mengelola data operasional dan pengguna dalam cakupan izin | Aksi hanya muncul sesuai permission dan scope. |
| `super_admin` | Pengawasan lintas organisasi, role, audit, dan pemeliharaan | Tindakan sensitif tetap memerlukan konfirmasi yang jelas. |
| Pengunjung publik | Melihat informasi terbatas pohon melalui QR | Tidak melihat data internal, PII, koordinat presisi, atau navigasi aplikasi. |

Role tidak boleh diasumsikan mendapat semua menu. Server adalah otoritas untuk akses; sembunyikan aksi tanpa permission dan sediakan keadaan akses ditolak yang membantu pengguna mengerti langkah berikutnya.

## 4. Ringkasan kebutuhan PRD

1. **Akun dan onboarding**: login dan registrasi mengikuti role publik yang disetujui. Untuk alur owner account-first, registrasi akun tidak meminta desa/blok/kebun; pendaftaran kebun dilakukan dari dashboard setelah akun dibuat.
2. **Kebun dan wilayah**: pencarian kebun, daftar yang mengikuti relasi pemilik/penugasan, detail lengkap, serta aksi tambah/ubah/hapus bagi pengguna berizin. Detail menghubungkan luas, desa, blok, owner, serta data pohon.
3. **Pohon**: daftar dan detail pohon, status, varietas, tanggal/umur tanam, pengukuran sebagai histori, foto, QR, dan histori aktivitas/panen.
4. **Aktivitas**: catatan pemupukan, penyemprotan, pembungaan, dan perkembangan buah. Form hanya menampilkan field yang sesuai jenis aktivitas.
5. **Panen dan laporan**: musim, sesi, catatan panen, ringkasan hasil, filter laporan, dan ekspor sesuai izin.
6. **Operasional admin**: profil pemilik/tenaga kerja, penugasan/kepemilikan, katalog produk, role/permission, organisasi, audit, log sinkronisasi, dan Trash Bin sesuai permission.
7. **Monitoring**: data cuaca dan telemetry perangkat bila tersedia. Kontrol perangkat/irigasi otomatis berada di luar cakupan.
8. **Mobile offline-first**: data lapangan dapat disimpan lokal saat offline. UI membedakan tersimpan lokal, menunggu sinkronisasi, tersinkron ke server, gagal, dan konflik.
9. **Privasi dan integritas**: jangan menampilkan data di luar scope. Jangan menghapus histori secara diam-diam. Hasil kosong, data belum tersedia, loading, error, konflik, dan sukses adalah keadaan yang berbeda.

## 5. Daftar halaman web dan fitur

Daftar ini mengikuti route web yang ada. Menu dan aksi tiap halaman tetap dikendalikan role/permission; halaman dalam inventaris bukan berarti dapat diakses semua role.

| Halaman / route | Tujuan dan fitur inti |
|---|---|
| Landing `/` dan QR publik `/t/:token` | Menjelaskan produk secara ringkas; aksi masuk; pemeriksaan informasi pohon publik dari QR/token; menampilkan hasil valid, QR tidak aktif/tidak ditemukan, atau lookup gagal dengan pesan netral. |
| Login `/login` | Masuk menggunakan server URL, email, dan kata sandi; tampilkan validasi, proses masuk, kegagalan koneksi/server, dan akses ke registrasi bila tersedia. |
| Registrasi `/register` | Membuat akun dengan role publik yang diizinkan; jangan menawarkan role admin/super admin. Form hanya meminta field wajib sesuai alur PRD. |
| Ringkasan `/dashboard` | KPI sesuai role/scope, ringkasan kebun/pohon/panen, aktivitas terbaru, dan status sinkronisasi untuk pengguna berizin. Empty state owner tanpa kebun mengarahkan ke **Daftarkan kebun**. |
| Desa `/villages` | Mencari dan melihat daftar/detail desa serta ringkasan blok/kebun; aksi pengelolaan mengikuti izin. Tampilan pemerintah desa berfokus pada desa yang terhubung ke akun. |
| Blok `/blocks` | Melihat daftar/detail blok, desa induk, status, kebun/penugasan; pemerintah desa mengajukan perubahan blok, admin meninjau dan menyetujui/menolak sesuai alur. |
| Kebun `/gardens` | Pencarian dan filter daftar; isi ringkas nama, desa/blok, luas, pemilik aktif, jumlah dan status pohon; tambah/ubah/hapus sesuai izin; hasil dibatasi scope. |
| Detail kebun `/gardens/:id` | Data penuh kebun dan lokasi, pemilik/penugasan yang diizinkan, ringkasan pohon, serta tautan ke pohon terkait. Hapus ditolak bila memiliki dependensi sesuai aturan. |
| Pohon `/trees` | Cari dan filter pohon berdasarkan kebun, varietas, atau status; daftar status harus memakai label teks. Aksi tambah/ubah mengikuti izin. |
| Detail pohon `/trees/:id` | Identitas dan konteks kebun, varietas, umur/tanggal tanam, status, foto, pengukuran, QR, histori aktivitas/panen; pengukuran baru ditambahkan sebagai histori. |
| Pusat QR `/qr-codes` | Cari/pilih pohon, lihat/generate/unduh QR dan operasi massal bagi pengguna berizin; tampilkan cakupan dan hasil per item. |
| Varietas `/varieties` | Katalog varietas, pencarian, detail serta pengelolaan data/media bila permission mengizinkan. |
| Produk `/products` | Kategori dan produk pertanian; cari, lihat, tambah/ubah/nonaktifkan sesuai izin; tampilkan kategori, merek, bahan aktif, satuan, dan deskripsi bila tersedia. |
| Aktivitas `/activities` | Histori/filter aktivitas kebun; tab/form kontekstual untuk pemupukan, penyemprotan, pembungaan, dan perkembangan buah; foto opsional bila didukung. |
| Panen & laporan `/harvest` | Musim panen, sesi, catatan/hasil, ringkasan produktivitas, filter berdasarkan kebun/blok/desa/varietas/periode, dan ekspor bagi pengguna berizin. |
| Pemilik & pekerja `/actors` | Profil pemilik dan tenaga kerja; hubungan kepemilikan/penugasan dan status periode sesuai permission. |
| Sistem & audit `/admin` | Pengguna, role/permission, organisasi, audit log, log sinkronisasi, serta Trash Bin; tampilkan bagian sesuai izin administrasi. |
| Cuaca & IoT `/monitoring` | Cuaca dan data telemetry dengan unit serta waktu pembaruan; keadaan perangkat/data tidak tersedia. Tidak merancang kontrol perangkat. |

## 6. Daftar layar mobile Android

Navigasi mobile yang saat ini ada memakai empat tujuan: **Beranda**, **Pohon**, **Scan QR**, dan **Sinkron**. Navigasi mobile harus memprioritaskan tugas lapangan, bukan menyalin sidebar admin. Tabel berikut adalah inventaris target desain dari PRD dan modul mobile; beberapa alur merupakan layar/form di dalam tab, bukan route mandiri yang sudah ada:

| Layar | Tujuan dan fitur inti |
|---|---|
| Login | Memasukkan alamat API, email, kata sandi; validasi; pesan jaringan/auth; tidak menggabungkan pengaturan admin. |
| Beranda | Salam/konteks akun, status online/offline, ringkasan kebun/pohon/antrean, akses ke tugas utama, serta aksi sinkronisasi. |
| Kebun dan blok tugas | Daftar area sesuai penugasan/kepemilikan, pencarian bila daftar panjang, konteks desa–blok–kebun. Jangan tampilkan kebun di luar scope. |
| Pohon | Daftar pohon lokal yang dapat dicari/filter, status, varietas, kebun; buka detail tanpa perlu mengulang pencarian setelah memilih konteks. |
| Detail pohon | Kode/nama, kebun, varietas, status, data tanam, pengukuran dan histori yang tersedia; akses ke catatan lapangan. |
| Scan QR | Memindai QR untuk membuka pohon yang dapat diakses; minta izin kamera pada konteks yang jelas; sediakan cari kode manual bila scan tidak berhasil. |
| Catat pengukuran | Pilih/konfirmasi pohon, isi ukuran yang diukur dengan satuan, tanggal awal yang wajar, catatan/foto opsional; simpan sebagai histori. |
| Catat aktivitas | Pilih jenis kegiatan dan tampilkan field relevan saja: pemupukan, penyemprotan, pembungaan, perkembangan buah. Simpan lokal saat offline. |
| Catat panen | Pilih musim/sesi/kebun/pohon yang sah, masukkan jumlah dan berat sesuai field aktif, validasi keterkaitan sebelum simpan. |
| Sinkronisasi/antrean | Jumlah antrean, status tiap catatan/foto, waktu sync, gagal/konflik, dan aksi coba lagi yang tidak menggandakan transaksi. |
| Profil/bantuan | Akun aktif, status akses, pilihan keluar dan bantuan yang memang tersedia. Tempatkan di area sekunder, bukan mengganggu pencatatan. |

## 7. Design Spec yang harus dipertahankan

Gunakan arah visual dan aturan dari Design Spec yang sudah ada; detail referensi tetap ada di [`DESIGN_SPEC.md`](./DESIGN_SPEC.md) dan [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md).

- **Arah**: Botanical Field Ledger — nuansa buku catatan lapangan yang rapi dan profesional. Minimalis, tenang, tidak terasa seperti template dashboard generik.
- **Warna**: aksen hijau hutan redup, dasar netral hangat pada light mode, charcoal kehijauan pada dark mode; hindari warna neon dan hitam pekat.
- **Token inti**: primary `#2B593F` / dark `#8FC09E`; background `#F7F6F2` / dark `#121613`; surface `#FFFFFF` / dark `#191F1B`; teks utama `#18201A` / dark `#ECEFE9`; secondary `#4E5A50` / dark `#A8B3AA`; divider `#E2E4DC` / dark `#2A332C`.
- **Tipografi**: Android gunakan Roboto/system sans. Web gunakan sans humanis. Isi minimal `16px` pada mobile; kode dan angka tabel dapat memakai angka tabular/monospace yang mudah dibedakan.
- **Bentuk/layout**: satu permukaan utama per kelompok informasi, ruang antarbagian, garis pemisah halus, tidak memakai card bertumpuk. Satu aksi primer yang jelas per layar.
- **Dark mode**: tersedia light/dark/system; gunakan token semantik yang sama, kontras tetap jelas, bayangan dikurangi, state tidak dibedakan oleh warna saja.
- **Android**: target sentuh minimal `48 × 48 dp`, label field permanen, satu kolom pada form, bottom navigation maksimal empat tujuan utama; form penuh untuk tugas kompleks dan bottom sheet untuk pilihan pendek.
- **Aksesibilitas**: target WCAG 2.2 AA, kontras terverifikasi, skala teks besar, fokus terlihat, nama kontrol untuk screen reader/TalkBack, serta navigasi keyboard web.
- **Gerak**: minim animasi; feedback cepat dan tidak menghambat tugas; hormati pengurangan gerak sistem.
- **Hindari**: ilustrasi AI generik, emoji dekoratif, metrik palsu, gradien mencolok, kartu KPI bertumpuk, badge gamifikasi, confetti, carousel otomatis, dan teks panjang tanpa hierarki.

## 8. Pola UX wajib lintas halaman

- Satu tugas utama per layar; istilah dan label konsisten.
- Jangan meminta ulang data/konteks yang sudah tersedia; prefill hanya jika nilainya benar dan masih relevan.
- Desa membatasi pilihan blok; konteks blok/kebun membatasi pohon yang ditampilkan.
- Pencarian mobile lebar dan mudah disentuh; filter sekunder dapat dilipat. Tabel web berubah menjadi kartu/list pada layar sempit.
- Bedakan data kosong, belum tersinkron, tidak berizin, gagal memuat, konflik, dan berhasil. Jangan menggunakan angka nol untuk mengganti data yang gagal dibaca.
- Pertahankan isian saat validasi/network error; cegah submit ganda; jangan mengumumkan berhasil tersimpan di server sebelum ada konfirmasi server.
- Aksi hapus/berisiko berada di area sekunder dan menjelaskan akibat hanya setelah dipilih. Histori pohon/aktivitas/panen tidak boleh hilang secara diam-diam.
- Konten operasional mengikuti permission dan scope; layout tidak boleh mengundang user mencari atau mengakses data di luar izinnya.

## 9. State yang perlu dirancang

Untuk setiap halaman relevan, sediakan tampilan:

1. Default/data tersedia.
2. Loading awal dan aksi sedang diproses.
3. Empty state yang membedakan belum ada data dari hasil pencarian kosong.
4. Error API/jaringan dengan opsi pemulihan.
5. Error permission/scope yang menjelaskan siapa yang dapat membantu.
6. Validasi form dengan nilai tetap tersimpan.
7. Sukses yang menjelaskan apa yang selesai.
8. Offline/pending sync, gagal sync, dan konflik pada fitur mobile.
9. Dark mode dan ukuran teks besar.

## 10. Batas pekerjaan redesign

- Redesign berfokus pada UI/UX. Pertahankan fitur, data, istilah domain, alur kerja, role, permission, scope, dan aturan bisnis dari PRD.
- Jangan menambah layar, form wajib, klaim produk, metrik, atau kemampuan yang tidak tercantum pada PRD/inventaris.
- Jangan menghapus fitur hanya karena tidak terlihat pada satu role; menu bersifat role/permission-aware.
- Jika desain mengharuskan perubahan flow, izin, API, atau data, tandai sebagai pertanyaan produk; jangan menganggap perubahan itu disetujui.
- Referensi desain pilihan pengguna dan instruksi khusus visual akan ditambahkan kemudian. **Bagian ini memang belum diisi.**

## 11. Prompt awal untuk Google Stitch

Berikan handoff ini, [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md), dan [`DESIGN_SPEC.md`](./DESIGN_SPEC.md) sebagai konteks. Jika fokus pada landing page, sertakan [`LANDING_PAGE_DESIGN_SPEC.md`](./LANDING_PAGE_DESIGN_SPEC.md). Ganti bagian dalam kurung siku sebelum mengirim prompt:

```text
Saya sedang melakukan redesign UI untuk produk yang sudah berjalan bernama Durian Farm. Gunakan dokumen Google Stitch Product Handoff, Product Design Spec, Design Spec, dan PRD yang saya lampirkan sebagai sumber konteks.

TUJUAN
Buat desain UI baru yang lebih jelas, nyaman dibaca, sederhana, dan profesional tanpa mengubah fungsi produk. Pertahankan alur kerja, nama data, role pengguna, permission, scope akses, dan fitur yang tertulis di PRD. Jangan menambahkan fitur, field wajib, angka, konten, atau klaim produk yang belum ada di dokumen.

CAKUPAN DESAIN SAAT INI
- Halaman/flow yang dikerjakan: [ISI NAMA HALAMAN, misalnya Kebun Saya dan Detail Kebun].
- Platform prioritas: Android/mobile; buat layout desktop responsif untuk halaman web yang sama bila relevan.
- Role pengguna untuk flow ini: [ISI ROLE, misalnya petani/pemilik kebun].
- Referensi visual yang saya pilih: [TEMPEL LINK, NAMA, ATAU DESKRIPSI REFERENSI; JIKA BELUM ADA, TULIS “BELUM DITENTUKAN”].
- Catatan khusus tambahan: [ISI NANTI; BOLEH DIKOSONGKAN].

ATURAN PRODUK
- Gunakan fitur dan batas halaman pada Product Handoff serta PRD. Menu dan tindakan hanya terlihat untuk role yang memiliki izin.
- Data kebun dan pohon hanya ditampilkan dalam scope pengguna. Jangan gunakan data contoh seolah-olah data produksi.
- Pertahankan alur hierarki Desa → Blok → Kebun → Pohon dan hubungan yang relevan pada setiap layar.
- Bedakan akun berhasil dibuat dengan kebun berhasil didaftarkan. Jangan meminta ulang data yang sudah dipilih atau diketahui.
- Catatan yang tersimpan offline tidak boleh diberi label seolah sudah tersinkron ke server.
- Jika ada aturan yang belum jelas atau konflik antar dokumen, tandai sebagai pertanyaan; jangan menebak keputusan produk.

ARAH UX/UI
- Ikuti arah Botanical Field Ledger dalam Design Spec: tenang, rapi, natural, dan profesional.
- Prioritaskan keterbacaan untuk pengguna dari berbagai usia, termasuk pengguna yang lebih tua. Gunakan teks yang jelas, label permanen, hierarki yang mudah dipindai, dan kontrol sentuh minimal 48 × 48 dp di Android.
- Gunakan warna kalem dan token warna yang tercantum di Design Spec. Buat light mode dan dark mode dengan kontras yang tetap jelas; hindari hitam pekat, warna neon, dan status yang dibedakan hanya dengan warna.
- Gunakan layout sederhana, ruang yang cukup, satu tindakan utama yang jelas per layar, dan form mobile satu kolom. Hindari card bertumpuk, dekorasi yang tidak bermakna, grafik tanpa data, ilustrasi AI generik, emoji dekoratif, serta animasi berlebihan.
- Sediakan loading, empty state, error, validasi, sukses, akses ditolak, dan status offline/sinkronisasi bila relevan untuk flow yang dipilih.
- Pertahankan input saat validasi atau koneksi gagal. Berikan pesan yang menjelaskan masalah dan langkah pemulihan.

CARA MENGERJAKAN
1. Baca dokumen konteks dan identifikasi tujuan utama serta role untuk halaman yang dipilih.
2. Rancang satu flow atau kelompok halaman terkait per iterasi. Jangan membuat ulang semua halaman sekaligus.
3. Sebelum menggambar layar, rangkum singkat halaman, komponen utama, dan state yang akan dibuat. Jika ada konflik kebutuhan, ajukan sebagai catatan terbuka.
4. Buat komponen dan pola navigasi yang konsisten dengan Design Spec agar dapat digunakan kembali di halaman lain.
5. Tampilkan versi Android/mobile terlebih dahulu. Sertakan desktop bila halaman tersebut ada di web.
6. Sertakan state normal dan state penting (loading, kosong, error, sukses, dark mode) yang sesuai dengan halaman tersebut.

HASIL YANG SAYA BUTUHKAN
- Desain high-fidelity untuk halaman/flow yang dipilih.
- Komponen utama dan aturan penggunaan ulangnya.
- Tampilan mobile Android dan desktop responsif bila relevan.
- Light mode dan dark mode.
- State penting dan copy UI berbahasa Indonesia yang singkat serta mudah dipahami.
- Catatan singkat tentang asumsi atau kebutuhan PRD yang belum jelas; jangan menyelesaikannya dengan menambah fitur.
```

Untuk iterasi halaman berikutnya, pertahankan prompt utama ini dan ubah bagian **Cakupan Desain Saat Ini** saja. Tambahkan referensi gambar setelah pengguna memilih arah visualnya.

## 12. Prompt khusus aplikasi Android/mobile

Gunakan prompt ini bila pekerjaan Stitch saat ini hanya untuk aplikasi mobile. Lampirkan handoff, [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md), [`DESIGN_SPEC.md`](./DESIGN_SPEC.md), dan PRD. Instruksi visual khusus masih dapat ditambahkan pada placeholder:

```text
Saya ingin meredesain UI aplikasi Android Durian Farm yang sudah berjalan. Fokus hanya pada pengalaman mobile Android portrait; jangan mendesain ulang web admin pada iterasi ini. Gunakan Google Stitch Product Handoff, Product Design Spec, Design Spec, dan PRD terlampir sebagai sumber kebutuhan.

TUJUAN
Bantu pemilik/pengelola dan tenaga kerja menyelesaikan pekerjaan kebun dengan mudah, termasuk ketika koneksi internet lemah. UI harus terasa sederhana, jelas, nyaman dibaca, dan dapat digunakan oleh orang yang lebih tua. Redesign tampilan dan navigasi tanpa mengubah fitur, data, role, permission, scope, atau aturan bisnis.

PENGGUNA DAN SCOPE
- Fokus utama: `tenaga_kerja` yang melihat area penugasan dan mencatat pekerjaan lapangan.
- Pemilik/`petani` hanya melihat kebun yang berhubungan dengan profil kepemilikannya dan aksi sesuai permission.
- Jangan tampilkan kebun/pohon di luar scope pengguna. Jangan menganggap semua role memiliki izin sync yang sama.
- Jika pengguna tidak berizin, belum memiliki penugasan, atau data gagal dimuat, tampilkan state yang benar dan langkah berikutnya; jangan menggantinya dengan daftar kosong palsu.

ALUR DAN LAYAR YANG PERLU DIRANCANG
Rancang satu sistem mobile yang konsisten untuk layar berikut. Hubungkan layar menjadi flow yang masuk akal; jangan membuat semua layar sekaligus menjadi satu dashboard padat.

1. Login: server URL, email, kata sandi, validasi, loading, pesan koneksi/auth, dan tampilkan/sembunyikan kata sandi. Jangan menambahkan form registrasi mobile jika flow PRD tidak menyatakannya.
2. Beranda: salam dan konteks akun, kebun/area yang sedang aktif bila ada, ringkasan pekerjaan, antrean lokal, status online/offline, dan satu tindakan utama untuk mulai bekerja.
3. Kebun dan Blok Saya: daftar sesuai scope, pencarian bila diperlukan, nama/lokasi dan konteks wilayah, serta pilihan kebun aktif yang jelas. Jika hanya ada satu kebun yang sah, pilih otomatis dan tetap tampilkan konteksnya.
4. Daftar Pohon: daftar dari kebun/penugasan aktif, pencarian nama, status, varietas, serta navigasi ke detail pohon. Jangan tampilkan ID hash atau kode pohon.
5. Detail Pohon: identitas pohon, kebun dan lokasi, varietas, status, tanggal/umur tanam bila ada, pengukuran terakhir, dan histori yang tersedia.
6. Catat Pengukuran: pilih/konfirmasi pohon, masukkan hanya ukuran yang diukur beserta satuannya, tanggal awal yang sesuai, catatan/foto opsional; simpan sebagai histori baru.
7. Catat Aktivitas: satu alur form yang menampilkan field sesuai jenis aktivitas—pemupukan, penyemprotan, pembungaan, atau perkembangan buah. Jangan tampilkan semua field sekaligus.
8. Catat Panen: pilih konteks kebun/musim/sesi/pohon yang valid; tampilkan input jumlah dan berat sesuai PRD serta validasi yang mudah dimengerti.
9. Scan QR: permintaan izin kamera pada waktu yang tepat, panduan scan singkat, hasil yang cocok dengan scope akun, dan jalan alternatif untuk mencari pohon berdasarkan nama/kebun jika scan gagal.
10. Sinkronisasi: ringkasan antrean, item menunggu/gagal/konflik, koneksi dan waktu sync terakhir, hasil per item, serta aksi coba lagi. Bedakan tersimpan di perangkat dari terkirim ke server.
11. Lainnya/Profil: identitas akun, bantuan bila tersedia, pengaturan tema, dan keluar. Tempatkan tugas yang jarang dipakai di sini.

NAVIGASI
- Gunakan navigasi bawah maksimal empat tujuan: **Beranda**, **Kebun**, **Catat**, dan **Lainnya**, sesuai Product Design Spec.
- Pohon dan detail pohon dibuka dari konteks kebun. Scan QR menjadi aksi yang mudah dijangkau dari alur pohon/catat; jangan menambah tab kelima.
- Sinkronisasi dapat diakses dari Beranda dan Lainnya, dengan indikator antrean yang terlihat tanpa mendominasi layar.
- Gunakan tombol kembali Android dengan perilaku yang konsisten. Jika ada draft, jelaskan pilihan menyimpan atau membuang sebelum meninggalkan form.

UX FORM DAN FEEDBACK
- Satu kolom pada form, label permanen, teks input minimal 16 px, kontrol sentuh minimal 48 × 48 dp, dan satu tombol utama yang jelas.
- Prefill konteks yang sudah dipilih; jangan meminta pengguna memilih kebun/pohon berulang tanpa alasan.
- Tampilkan progres hanya untuk flow multi-langkah yang nyata. Pertahankan isian saat validasi atau jaringan gagal.
- Setelah simpan offline, katakan “Tersimpan di perangkat — menunggu sinkronisasi”. Setelah server mengonfirmasi, baru katakan “Tersinkron”. Cegah submit berulang.
- Status konflik, error database, gagal jaringan/API, izin ditolak, belum ada penugasan, dan data kosong harus memiliki pesan yang berbeda. Jangan tampilkan “0” atau empty state jika data gagal dibaca.

ARAH VISUAL DAN AKSESIBILITAS
- Ikuti Botanical Field Ledger pada Design Spec: hijau hutan yang tenang, latar netral hangat di light mode dan charcoal kehijauan di dark mode.
- Gunakan semantic color token dari dokumen; jangan memakai warna neon, hitam pekat, gradien dekoratif, atau status berbasis warna saja.
- Gunakan Roboto/system sans, hirarki teks kuat, angka yang mudah dibandingkan, ruang yang cukup, permukaan sederhana, dan pemisah halus.
- Rancang light mode, dark mode, serta ukuran teks besar. Pastikan tombol, field, dialog, bottom sheet, status bar, dan navigasi tetap terbaca dalam kedua tema.
- Ikuti target WCAG 2.2 AA/TalkBack: label aksesibel, fokus dan urutan baca jelas, kontras memadai, state memakai teks dan ikon, bukan warna saja.
- Gerak minimal dan tidak menghambat pekerjaan lapangan. Hindari onboarding carousel, confetti, parallax, animasi berulang, card bertumpuk, emoji, dan ilustrasi AI generik.

STATE YANG HARUS ADA
- Pertama kali masuk / belum ada data lokal.
- Data tersedia dan pengguna memiliki satu atau beberapa kebun.
- Loading awal dan simpan sedang berlangsung.
- Belum ada kebun dalam scope/penugasan.
- Akses ditolak atau sesi berakhir.
- Offline dengan data lokal tersedia.
- Berhasil disimpan lokal dan menunggu sinkronisasi.
- Sinkronisasi berhasil, gagal, atau konflik.
- Error pembacaan/penyimpanan lokal.
- Validasi form gagal dengan input tetap ada.

BATASAN DAN HASIL
- Jangan mengubah kebutuhan PRD, menambahkan field wajib, data contoh, metrik, role, permission, atau aksi server yang tidak ada.
- Jika ada konflik atau kebutuhan yang belum ditetapkan, tulis sebagai pertanyaan terbuka; jangan menebak.
- Buat high-fidelity screen dan flow yang konsisten, mulai dari Login → Beranda → Kebun → Pohon → Catat → Status simpan/sinkron.
- Sertakan komponen yang dapat digunakan ulang, versi light/dark, dan state penting tiap layar.
- Mulai dari layar **[ISI LAYAR/FLOW YANG INGIN DIDESAIN DULU]**.
- Referensi visual pilihan saya: **[TEMPEL REFERENSI ATAU TULIS “BELUM DITENTUKAN”]**.
- Instruksi visual khusus tambahan: **[AKAN SAYA TAMBAHKAN NANTI]**.
```
