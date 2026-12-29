# Audit UI Stitch Durian Farm R4

## Cakupan

Isi teks pratinjau diperiksa untuk 348 frame dalam 87 kelompok halaman. Web Admin mencakup 55 kelompok dan Web Petani 32 kelompok. Setiap kelompok memiliki Desktop Light, Desktop Dark, Mobile Light, dan Mobile Dark. Isi teks kedua tema cocok setelah penanda tema diabaikan. Contoh visual dashboard Admin, beranda Petani, dan formulir lokasi mobile diperiksa pada kanvas.

Audit ini membandingkan pratinjau dengan kode web, validasi API, dan rute API. Interaksi tombol, navigasi prototipe, ukuran sentuh, kontras terukur, dan perilaku saat aplikasi berjalan belum diuji pada setiap frame. Nama frame saja tidak membuktikan fungsi berjalan. APK R4 tidak termasuk kumpulan yang diaudit.

**P1** berarti perbedaan atau risiko terhadap kebenaran tindakan yang perlu didahulukan. **P2** berarti perlu penyempurnaan atau bukti desain tambahan. **Selaras** berarti tidak ditemukan perbedaan jelas pada isi yang diperiksa, dengan pengujian interaksi tetap diperlukan. Jumlah prioritas mencakup risiko yang masih perlu diverifikasi.

## Web Admin

| Halaman | Prioritas | Temuan dan tindakan |
|---|---|---|
| Wilayah — Daftar & Detail Desa | P2 | Daftar menampilkan ringkasan desa. Perjelas jalur dari Detail ke rincian desa dan blok terkait. |
| Wilayah — Daftar & Detail Blok | P2 | Hierarki desa terlihat. Pisahkan aksi Tinjau untuk status menunggu dari Ubah untuk blok yang disetujui. |
| Wilayah — Tambah & Ubah Desa/Blok | P2 | Form yang terbaca adalah blok. Sediakan keadaan form desa dan keadaan ubah dengan nilai awal yang jelas. |
| Wilayah — Pengajuan Blok Baru | P2 | Daftar pengajuan terlihat. Bedakan akses mengajukan dengan akses menyetujui sesuai izin. |
| Wilayah — Tinjau & Konfirmasi Blok | Selaras | Pilihan setuju dan tolak serta catatan penolakan terlihat. Pastikan status akhir mengikuti respons server. |
| Kebun — Daftar Kebun | Selaras | Pencarian, lokasi, status kelengkapan, dan aksi per baris tersedia dalam pratinjau. |
| Kebun — Detail Kebun | P2 | Lokasi dan penanggung jawab jelas. Pisahkan aksi utama dari tautan pemilik dan pohon yang berhimpitan pada teks. |
| Kebun — Daftarkan Kebun | P1 | Form mewajibkan desa, blok, luas, dan pemilik. API menerima nama saja pada pembuatan awal. Selaraskan alur sesuai kewenangan dan keputusan produk. |
| Kebun — Lengkapi Lokasi & Luas | P2 | Koordinat dan satuan terlihat. Tampilkan validasi rentang lintang dan bujur serta konversi luas ke m². |
| Kebun — Ubah Data Kebun | P2 | Form tersedia. Pastikan luas dan deskripsi memakai nilai awal, dengan batal yang mempertahankan data lama. |
| Kebun — Pemilik & Tenaga Kerja | P1 | Label wewenang dan peran per petugas berpotensi menyiratkan izin bebas. Pisahkan hubungan kepemilikan, penugasan, dan permission akun. |
| Pohon — Daftar Pohon | P2 | Kode dan varietas mudah ditemukan. Ganti ukuran lingkar dengan diameter sesuai kontrak pengukuran. |
| Pohon — Detail, Pengukuran & Foto | P1 | Pratinjau menyebut lingkar batang, sedangkan API menyimpan diameter batang. Ubah label dan histori agar tidak menukar dua ukuran. |
| Pohon — Tambah & Ubah Pohon | P2 | Label, varietas, dan tahun terlihat. Cocokkan status pohon dan batas akses dengan form aktual. |
| Pohon — Tambah Pengukuran | P1 | Lingkar dan tinggi ditandai wajib. API meminta minimal satu dari diameter, tinggi, atau lebar tajuk. Sertakan tanggal dan foto opsional. |
| Pohon — Konfirmasi Hapus Pohon | P1 | Contoh pohon memiliki riwayat tetapi dialog menawarkan hapus. API menolak penghapusan jika ada riwayat yang dilindungi. Tawarkan perubahan status. |
| Aktivitas — Histori Perawatan | P2 | Jenis dan cakupan tercantum. Pastikan detail membuka jenis dan catatan yang benar. |
| Aktivitas — Form Penyiraman | P2 | Durasi dan sumber air ditandai wajib. Cocokkan dengan kontrak aktivitas yang menyediakan metode, jumlah, satuan, dan tanggal. |
| Aktivitas — Form Pemupukan | P1 | Form tampak memilih satu pupuk. Kontrak mencakup daftar item; sediakan tambah produk dan dosis sesuai satuan. |
| Aktivitas — Form Pemangkasan | P2 | Tujuan dan sisa pangkas ditampilkan sebagai pilihan wajib. Cocokkan dengan metode, catatan, dan cakupan yang diterima API. |
| Aktivitas — Form Penyemprotan | P1 | Pemilihan kebun/blok dan satu bahan perlu dicocokkan dengan tree_id serta daftar items wajib pada API. |
| Aktivitas — Form Pembungaan | P1 | Perkiraan dompol ditandai wajib. API mewajibkan status pembungaan dan pohon, sedangkan jumlah opsional. Tambahkan tanggal dan foto. |
| Aktivitas — Form Perkembangan Buah | P1 | Umur buah wajib di pratinjau, tetapi API meminta tahap perkembangan dan pohon. Jumlah bersifat opsional. Selaraskan field. |
| Panen — Musim Panen | P2 | Daftar dan status ada. Tambahkan pratinjau form buat/ubah musim dengan tanggal awal dan akhir. |
| Panen — Sesi & Hasil per Pohon | P2 | Jumlah dan berat terlihat. Tambahkan form sesi dan catat hasil yang menunjukkan konteks musim, kebun, dan pohon. |
| Panen — Detail Catatan Panen | Selaras | Pohon, sesi, jumlah, berat, dan mutu terlihat. Tautan ubah tetap perlu diuji. |
| Panen — Penjualan & Pendapatan | P1 | Status Lunas menyiratkan pembayaran. API menggunakan draft, confirmed, dan void. Pakai status transaksi yang sesuai. |
| Panen — Konfirmasi & Batal Penjualan | P1 | Pisahkan izin sales.record untuk konfirmasi dan sales.manage untuk pembatalan. Hindari menyamakan konfirmasi dengan pembayaran lunas. |
| Panen — Laporan & Ekspor CSV | P2 | Rekap dan ekspor terlihat. Perjelas filter periode, cakupan izin, dan keadaan ekspor gagal. |
| State — Loading Data | Selaras | Pesan memuat daftar memberi konteks. |
| State — Pencarian Kosong | Selaras | Kata kunci dan aksi hapus pencarian terlihat. |
| State — Validasi Inline | P1 | Pesan masih memakai lingkar dan mewajibkan tinggi. Samakan dengan aturan minimal satu ukuran diameter/tinggi/tajuk. |
| State — Gagal Simpan & Coba Lagi | Selaras | Pesan gagal, isian dipertahankan, dan tombol coba lagi terlihat. |
| State — Simpan Sukses | P2 | Pesan menyebut buku kebun. Gunakan istilah konsisten dengan halaman histori pengukuran. |
| State — Akses Ditolak | P2 | Pesan memberi jalan kembali. Ganti peran contoh Admin Wilayah/Operator Kebun dengan izin yang benar. |
| Dashboard Admin — Antrean Mendesak | P1 | Aksi utama Daftarkan Kebun bersaing dengan antrean mendesak. Pastikan jenis antrean benar-benar tersedia dari sumber data dan izin pengguna. |
| Dashboard Admin — Loading | Selaras | Memuat antrean dan ringkasan dinyatakan secara eksplisit. |
| Pusat QR — Pilih Kebun & Pohon | Selaras | Pemilihan pohon dan status cetak terlihat. Uji cakupan pilihan serta akses ke pratinjau. |
| Pusat QR — Pratinjau Label & Cetak | P2 | Pratinjau menunjukkan jumlah label dan ukuran. Cocokkan jumlah terpilih serta pengaturan cetak dengan fitur aktual. |
| Pusat QR — Pencarian Kosong | Selaras | Tersedia aksi menghapus pencarian. |
| Varietas — Daftar & Detail | P2 | Daftar tersedia. Pastikan perkiraan masa panen berasal dari data yang memang tersedia. |
| Varietas — Tambah, Ubah & Validasi | P2 | Kode unik dan masa panen ditampilkan. Cocokkan batas wajib dengan validasi API. |
| Varietas — Konfirmasi Nonaktifkan | Selaras | Dampak terhadap pemilihan baru dan histori dijelaskan. |
| Pupuk & Obat — Daftar & Detail | P2 | Satuan dan dosis acuan terlihat. Cocokkan dengan kategori serta field produk aktual. |
| Pupuk & Obat — Tambah, Ubah & Validasi | P2 | Satuan jelas. Periksa apakah dosis acuan memang wajib dan sesuai jenis produk. |
| Pupuk & Obat — Gagal Simpan Coba Lagi | Selaras | Isian dipertahankan dan aksi coba lagi terlihat. |
| Pengguna & Peran — Daftar & Detail | P1 | Peran contoh mencampur pemilik, petugas, dan Admin Wilayah dengan role akun. Pisahkan role aplikasi dari hubungan bisnis. |
| Pengguna & Peran — Penugasan & Izin | P1 | Hak catat per kebun ditampilkan seperti pengaturan role. Cocokkan dengan permission akun dan mekanisme penugasan aktual. |
| Pengguna & Peran — Konfirmasi Nonaktifkan | P2 | Dampak akun disebutkan. Verifikasi pesan terhadap perilaku sesi dan sinkronisasi aktual. |
| Pengguna & Peran — Akses Ditolak | P2 | Klaim hanya Super Admin dapat mengubah peran perlu mengikuti permission aktual dan batas role produk. |
| Sinkronisasi — Antrean & Konflik | P1 | Pratinjau mengandaikan antrean dan konflik perangkat tersedia untuk admin. Cocokkan dengan data log yang disediakan API. |
| Sinkronisasi — Detail & Coba Lagi | P1 | Tombol coba lagi dari server tidak otomatis berarti dapat mengirim ulang data lokal HP. Arahkan pemulihan ke perangkat jika diperlukan. |
| Sinkronisasi — Antrean Kosong | P2 | Pernyataan semua terkirim perlu didukung hasil sinkronisasi yang terverifikasi. |
| Audit — Filter Waktu & Aktor | Selaras | Filter dan daftar perubahan tersedia dalam pratinjau. |
| Audit — Detail Perubahan | Selaras | Nilai sebelum dan sesudah terlihat. Uji data yang tidak tersedia dan penyamaran data sensitif. |

## Web Petani

| Halaman | Prioritas | Temuan dan tindakan |
|---|---|---|
| Beranda — Kebun Aktif & Tugas | P1 | Catat Perawatan muncul dua kali di desktop. Jadwal tugas berikutnya belum ditemukan sumbernya pada alur yang diperiksa. Cuaca sebaiknya berada di dashboard kebun. |
| Kebun — Daftar Kebun Saya | Selaras | Status aktif dan aksi lengkapi terlihat. Pertahankan pembatasan data berdasarkan akses akun. |
| Kebun — Detail Kebun Aktif | P2 | Cuaca hanya ringkas. Tambahkan lokasi desa, sumber BMKG, waktu prakiraan, dan akses prakiraan tiga hari di dashboard kebun. |
| Kebun — Daftarkan Kebun Baru | P1 | Pratinjau meminta desa/blok dan luas pada langkah pertama. Form web aktual hanya meminta nama kebun saat pendaftaran awal. |
| Kebun — Lengkapi Lokasi & Luas | P1 | Luas ditulis Ha dan semua field diwajibkan. Web menggunakan m² untuk pengisian luas. Cocokkan satuan, pilihan wilayah, dan aturan wajib dengan form aktual. |
| Kebun — Ubah Data Kebun | P2 | Nama dan luas terlihat. Periksa nilai awal, validasi, dan field tambahan yang didukung. |
| Kebun — Penugasan Tenaga Kebun | P2 | Aksi lepas tugas terlihat. Pastikan tombol hanya tampil bagi akun yang berizin mengelola penugasan. |
| State — Tanpa Kebun | P2 | CTA pendaftaran jelas. Gunakan sapaan netral dan hindari janji pencatatan jadwal yang belum tersedia. |
| State — Loading Data | Selaras | Ada penanda sedang memuat data kebun. |
| Pohon — Daftar Pohon Kebun | P1 | Kolom lingkar dan tinggi perlu mengikuti diameter batang serta tinggi pada kontrak API. |
| Pohon — Detail, Foto & Histori | P1 | Histori menggunakan lingkar batang. Ganti menjadi diameter dan pertahankan satuan serta foto yang sesuai. |
| Pohon — Tambah & Ubah Pohon | P2 | Kode label, varietas, dan tahun tersedia. Periksa status dan aturan kode sesuai alur aktual. |
| Pohon — Ukur Satuan cm/m | P1 | Lingkar dan tinggi diwajibkan. API menerima minimal satu dari diameter, tinggi, atau lebar tajuk. Tambahkan tanggal serta foto opsional. |
| State — Pencarian Kosong | Selaras | Aksi menampilkan semua pohon membantu pemulihan pencarian. |
| Perawatan — Histori Kebun | P2 | Jenis dan cakupan terlihat. Cocokkan detail dengan catatan sumber dan izin. |
| Perawatan — Form Penyiraman | P2 | Durasi diwajibkan dalam pratinjau. Cocokkan dengan metode, jumlah, satuan, dan tanggal pada kontrak aktivitas. |
| Perawatan — Form Pemupukan | P1 | Form menunjukkan satu jenis pupuk. Tambahkan daftar produk dan jumlah tiap item sesuai kontrak. |
| Perawatan — Form Pemangkasan | P2 | Tujuan dan jumlah cabang perlu dicocokkan dengan metode serta catatan yang didukung. |
| Perawatan — Form Penyemprotan | P1 | Konteks blok saja belum cukup untuk kontrak tree_id. Sediakan pilihan pohon dan daftar bahan sesuai API. |
| Perawatan — Form Pembungaan | P1 | Jumlah dompol ditandai wajib. Status pembungaan wajib, jumlah opsional. Sertakan tanggal dan foto bila diperlukan. |
| Perawatan — Form Perkembangan Buah | P1 | Pratinjau mewajibkan umur dan jumlah. API meminta tahap perkembangan, sementara jumlah opsional. |
| Panen — Musim Panen | P2 | Daftar musim terlihat. Tambahkan form buat musim dan validasi tanggal. |
| Panen — Sesi & Hasil per Pohon | P2 | Aksi catat tersedia. Tambahkan form sesi dan hasil per pohon dengan validasi jumlah dan berat. |
| Panen — Detail Catatan Panen | Selaras | Identitas pohon, berat, jumlah, dan mutu terlihat. |
| Panen — Penjualan | P1 | Status Lunas tidak setara dengan confirmed. Tampilkan status transaksi dan izin yang sesuai. |
| Panen — Konfirmasi & Batal Penjualan | P1 | Konfirmasi dan pembatalan perlu izin berbeda. Hindari mengunci tindakan hanya berdasarkan sebutan Pemilik Kebun. |
| Panen — Laporan & Ekspor | P2 | Ekspor terlihat. Perjelas filter dan cakupan akses laporan. |
| State — Data Kosong | Selaras | Keadaan belum ada panen menawarkan aksi pertama. |
| State — Validasi Angka | P1 | Validasi memakai lingkar dan tinggi wajib. Terapkan diameter serta aturan minimal satu ukuran. |
| State — Gagal Simpan & Coba Lagi | Selaras | Pesan gagal mempertahankan isian dan menyediakan coba lagi. |
| State — Simpan Sukses | Selaras | Catatan terbaru terlihat setelah berhasil disimpan. |
| State — Akses Ditolak | P1 | Pembatasan penjualan memakai nama peran bisnis saja. Gunakan permission sales.record dan sales.manage serta cakupan kebun. |

## Kekosongan lintas halaman

- Admin belum memiliki kelompok R4 tersendiri untuk Organisasi, Penggunaan Akses, Role & Permission, Pusat Data Terhapus, dan Monitoring Cuaca & IoT. Menu atau nama pada sidebar tidak membuktikan alurnya selesai.
- Sidebar web saat ini memilih susunan Admin penuh berdasarkan `super_admin`. Akun `admin` biasa mengikuti cabang navigasi lain yang bergantung pada permission. Perlu keputusan pemetaan role sebelum menyalin sidebar R4 ke implementasi.
- Dashboard kebun Petani perlu keadaan BMKG tanpa kode desa, gagal memuat, data cache, dan atribusi. Dashboard global tidak perlu menampilkan cuaca sesuai pengujian web.
- Form buat penjualan, musim, sesi, dan catat hasil panen perlu ditampilkan secara eksplisit. Periksa juga dialog tambah/ubah desa, penugasan, dan pengaturan izin.
- Mobile menampilkan daftar ringkas dan formulir satu kolom pada contoh yang diperiksa. Perlu pengujian drawer, filter terbuka, fokus keyboard, tombol ketika keyboard muncul, serta kontras dan ukuran target sentuh.
- Desain APK terakhir yang teridentifikasi adalah R3. Audit alur APK memerlukan pemeriksaan terpisah.

## Rujukan kode

- `durian-farm-web/src/components/AddGardenWizardModal.tsx` dan `durian-farm-web/src/components/PetaniDashboardView.tsx`
- `durian-farm-web/src/components/PetaniGardenDashboard.tsx`, `durian-farm-web/src/pages/MonitoringPage.tsx`, dan `durian-farm-web/src/components/AdminLayout.tsx`
- `durian-farm-web/src/pages/TreesPage.tsx` dan `durian-farm-api/app/Http/Requests/Api/V1/TreeMeasurementRequest.php`
- `durian-farm-api/app/Http/Controllers/Api/V1/TreeController.php` untuk batas penghapusan
- `durian-farm-api/app/Http/Requests/Api/V1/CareActivityRequest.php`, `FertilizationRecordRequest.php`, `SprayingRecordRequest.php`, `FloweringRecordRequest.php`, dan `FruitDevelopmentRecordRequest.php`
- `durian-farm-api/routes/api.php` dan `durian-farm-api/app/Http/Controllers/Api/V1/HarvestSaleController.php` untuk izin dan status penjualan
- `durian-farm-web/src/pages/AdminPage.tsx`, `durian-farm-api/database/seeders/RoleRedesignSeeder.php`, dan `durian-farm-web/e2e/bmkg-weather-garden.spec.ts`

Tidak ada perubahan pada desain Stitch atau kode aplikasi selama audit.
