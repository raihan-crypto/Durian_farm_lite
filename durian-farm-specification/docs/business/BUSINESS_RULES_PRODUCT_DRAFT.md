# Business Rules — Durian Farm Product Draft

- **Status**: `DRAFT` (usulan dari inventaris fitur terbaru; tidak menggantikan aturan terverifikasi)
- **Versi**: 1.3
- **Tanggal**: 2026-12-11
- **PRD terkait**: [`PRD_SISTEM_DURIAN_FARM.md`](./PRD_SISTEM_DURIAN_FARM.md)
- **Aturan runtime terverifikasi saat ini**: [`BUSINESS_RULES.md`](./BUSINESS_RULES.md)
- **Target ID/kode wilayah**: [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md)
- **Target sesi login web**: [`WEB_LOGIN_SESSION_SPEC.md`](../security/WEB_LOGIN_SESSION_SPEC.md)
- **Provider cuaca target**: [`BMKG_WEATHER_API_SPEC.md`](../design/BMKG_WEATHER_API_SPEC.md)

> Gunakan dokumen ini untuk meninjau perubahan aturan bisnis yang diperlukan bagi blueprint produk. Jika berbeda dengan `BUSINESS_RULES.md`, implementasi harus mengikuti aturan terverifikasi sampai keputusan dan sinkronisasi perubahan disetujui.

## 1. Aktor dan akses

- Versi produk ini hanya mendukung dua role aplikasi: `super_admin` dan `petani`.
- `super_admin`: administrasi lintas organisasi sesuai kebijakan, termasuk pengguna, konfigurasi, audit, Trash Bin, pemulihan, dan purge.
- `petani`: mengelola kebun dalam cakupan akun, pohon, pengukuran, aktivitas, panen, dan laporan sesuai permission.
- Pemilik kebun adalah profil/relasi bisnis, bukan role aplikasi terpisah. Penugasan kebun/blok juga merupakan cakupan bisnis dan tidak menambah role.
- Pengunjung QR tidak memiliki akun/role dan hanya dapat melihat whitelist data publik.
- Role `admin`, `tenaga_kerja`, dan `pemerintah_desa` berada di luar cakupan produk versi ini dan tidak boleh ditawarkan saat registrasi, pengelolaan pengguna, atau pemilihan role.
- Akun dinonaktifkan atau dihapus tidak dapat menggunakan API; tokennya dicabut.
- Server memeriksa role, permission, organisasi, ownership, dan cakupan kebun/blok pada setiap operasi.
- **Sesi login web** untuk `super_admin` dan `petani` berakhir setelah idle 15 menit. Sebelum pukul 23.59.59 `Asia/Jakarta` pada tanggal login, status autentikasi harian memungkinkan sesi aktif dipulihkan tanpa username/password. Status harian tidak diperpanjang oleh aktivitas dan dicabut oleh logout manual; setelah batas harian, login kredensial wajib. Aturan rinci dan state UI mengikuti [`WEB_LOGIN_SESSION_SPEC.md`](../security/WEB_LOGIN_SESSION_SPEC.md). Ini aturan target produk, bukan klaim runtime yang sudah diterapkan.

## 2. Wilayah, kepemilikan, dan kode

- Hierarki: Desa → Blok → Kebun → Pohon. Kebun dimiliki individu atau kelompok sesuai kategori kepemilikan yang didukung.
- Desa, Blok, Kebun, dan Pohon memiliki ID hash acak internal yang stabil, tidak berasal dari nama atau data parent. Algoritma/encoding/panjang ID masih harus diputuskan.
- Kode wilayah berada pada Desa. Pohon memiliki kode identifikasi ringkas turunan sesuai `ID_AND_TERRITORY_CODE_SPEC.md`; kode bukan ID internal. Blok dan Kebun tetap ditampilkan melalui nama/konteks tanpa kode input tersendiri.
- Desa dan Blok adalah pengelompokan relasional; kode Desa tidak disisipkan ke ID internal entitas anak. Perubahan parent tidak mengubah ID anak; kode identifikasi pohon tampilan mengikuti lokasi terbarunya sesuai aturan kode pohon.
- Katalog wilayah referensi mencakup Indonesia; Petani memilih Provinsi → Kabupaten/Kota → Kecamatan → Desa melalui pilihan dinamis dari database, bukan SQL `ENUM`.
- Setiap Desa yang mulai digunakan menyediakan minimal 30 Blok awal (`Blok 01`–`Blok 30`) secara lazy dan idempoten. Import katalog nasional tidak membuat Blok untuk semua Desa.
- Blok tampil sebagai aktif/terpakai pada daftar utama Admin setelah memiliki kebun yang tidak dihapus. Desa tampil aktif/terpakai setelah memiliki Blok yang digunakan oleh kebun. Daftar utama Admin dipaginasi dan tidak menampilkan seluruh katalog nasional.
- Luas kebun menggunakan meter persegi (`m²`) untuk input, penyimpanan, API, dan tampilan. Migrasi nilai runtime hektare mengalikan nilai lama dengan 10.000 sebelum menyimpan nilai kanonik m².
- Total persentase kepemilikan aktif pada satu kebun maksimal 100% bila persentase kepemilikan digunakan.
- Cakupan kerja Petani dapat berlaku pada kebun atau blok; cakupan blok mengikuti kebun di dalam blok.
- Nama duplikat boleh terjadi selama data lokasi belum lengkap. Nama Desa saja tidak cukup untuk auto-merge; pencocokan memakai konteks administratif dan memerlukan konfirmasi jika ada ambiguitas.
- Kode Desa nasional harus memakai sumber dan format yang disetujui setelah diverifikasi. Kode Desa yang dapat ditampilkan belum ditetapkan untuk record belum lengkap.
- Owner hanya melihat kebun dengan hubungan kepemilikan aktif; owner bersama dapat mengakses bila tercatat aktif dan memiliki izin.

## 3. Pengelolaan Blok versi produk

Super Admin mengelola wilayah operasional dan Blok. Katalog referensi nasional dibedakan dari daftar Desa/Blok yang telah dipakai. Blok mengelompokkan Kebun melalui relasi ID di bawah satu Desa dan tidak mempunyai kode tampilan terpisah. Setiap Desa yang mulai digunakan menyediakan minimal 30 Blok awal. Petani memilih Blok pada alur **Lengkapi data** setelah kebun tercatat.
- Form awal kebun hanya meminta **Nama Kebun**. Record kebun langsung dibuat tanpa status Draft dan tanpa Desa sementara.
- Pada **Lengkapi data**, Petani melengkapi Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok yang merupakan anak dari Desa tersebut, dan luas m². Patokan/deskripsi opsional.
- Dashboard menandai kebun dengan lokasi belum lengkap sampai pelengkapan selesai. Kebijakan operasi domain sebelum lokasi lengkap belum diputuskan.

## 4. Pohon, aktivitas, dan panen

- Pohon mempunyai ID hash internal yang stabil, token QR terpisah, dan kode identifikasi tampilan ringkas dengan format `[KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]` (contoh `D02-07-012-BW`). Kode tampilan bukan primary key atau token QR. Perubahan varietas memperbarui segmen terakhir; perpindahan pohon memperbarui konteks desa/kebun pada kode, sedangkan nomor pohon tetap melekat pada pohon. Aturan pembentukan nomor dan kompatibilitas data lama dirinci di `ID_AND_TERRITORY_CODE_SPEC.md`. Status mengikuti daftar domain; ringkasan nonaktif tidak menghapus label status rinci.
- Pengukuran dan aktivitas bersifat histori. Catatan baru menambah histori, bukan menimpa rekaman lama.
- Pemupukan/penyemprotan menyimpan metode, produk, dosis, tanggal, dan catatan sesuai aturan jenisnya.
- Pembungaan dapat memuat jumlah bunga/status; perkembangan buah dapat memuat tahap/jumlah sesuai field yang didukung.
- Foto divalidasi tipe dan ukuran, diproses aman, serta memiliki lifecycle penyimpanan terpisah bila proses upload asynchronous.
- Musim panen berisi sesi; catatan panen terhubung ke pohon dan sesi yang sama. Pohon tidak dicatat dua kali pada sesi yang sama.
- Total jumlah buah/berat divalidasi terhadap detail grade bila detail grade digunakan.

## 5. QR dan privasi publik

- Token QR unik dan acak; dapat diaktifkan, dinonaktifkan, atau diregenerasi.
- Gambar QR dapat ditampilkan/diunduh. Operasi massal menghasilkan status per item.
- Rancangan visual label outdoor mengusulkan modul hitam QR yang lebih tebal/padat tanpa memperbesar bidang QR fisik dan tanpa mengubah matriks, token, endpoint, atau tingkat koreksi kesalahan H saat logo digunakan. Rancangan masih DRAFT, harus mengikuti quiet zone, dan baru dapat diterapkan setelah uji pindai hasil cetak. Kode cetak target memakai awalan kebun 1–3 huruf dan nomor urut 2 digit `01–99`; lihat [`TREE_PRINTED_LABEL_SPEC.md`](../design/TREE_PRINTED_LABEL_SPEC.md).
- Halaman publik menggunakan whitelist; tidak mengungkapkan informasi pribadi owner, nomor telepon/akun, token internal, atau koordinat GPS presisi.
- Regenerasi token membuat QR sebelumnya tidak menjadi token aktif; dampak ini harus dijelaskan sebelum tindakan.

## 6. Dashboard, sinkronisasi, cuaca, dan IoT

- Dashboard Petani web menampilkan jumlah kebun, luas total area, jumlah pohon, panen, revenue, dan kartu kebun dalam scope akun. Dashboard Kebun mengulang ringkasan dengan nilai hanya untuk kebun aktif dan menempatkan cuaca di konteks kebun.
- Dashboard Petani dapat menampilkan maksimal satu kebun terakhir yang dibuka, aktivitas terbaru lintas kebun dengan nama kebun asal, serta pengingat data yang diketahui belum lengkap dan memiliki tindakan lanjut. Bagian ini hanya tampil berdasarkan data valid; jangan membuat pengingat dari kegagalan pemuatan.
- Panen di kedua dashboard dapat dilihat dalam kg atau butir. Butir dan kilogram adalah ukuran terpisah; jangan mengkonversi salah satunya menjadi yang lain. Revenue ditampilkan dalam Rupiah; bila sumbernya belum tersedia tampilkan **Belum tersedia**, bukan nol atau estimasi.
- Kartu kebun pada Dashboard Petani dan halaman Kebun memakai komponen yang sama; kode/nomor kebun, luas, dan populasi pohon tidak ditampilkan pada kartu. Seluruh permukaan kartu membuka kebun tanpa tombol terpisah.
- Dashboard Kebun Petani memuat Ringkasan & Cuaca, Info Kebun, Pohon, Aktivitas/Perawatan, dan Panen. Ruang kerja Aktivitas/Perawatan memuat Penyiraman, Pemupukan, dan Pruning dengan sasaran per pohon atau per kebun. Penyemprotan, Pembungaan, dan Perkembangan buah yang sudah tersedia tetap dipertahankan. Detail Pohon memuat Pengukuran & riwayat serta QR; Panen memuat Sesi & catatan panen serta Laporan.
- Catatan perawatan wajib memiliki satu sasaran: satu pohon di dalam kebun yang dipilih, atau satu kebun. Catatan per kebun disimpan satu kali dengan `garden_id`; jangan menduplikasi catatan menjadi satu record untuk setiap pohon.
- Form perawatan menyesuaikan jenis: Penyiraman menyimpan metode dan volume opsional; Pemupukan memiliki item produk dan dosis; Pruning menyimpan jenis pruning. Histori memperlihatkan tanggal, jenis, sasaran, kebun, pencatat, dan catatan.
- Filter aktivitas terdiri atas jenis melalui tab, kebun, sasaran, rentang tanggal, dan pencarian nama pohon/kebun. Hasil tetap dipaginasi dan mengikuti scope akses Petani.
- Dashboard Pohon merangkum semua pohon dalam scope Petani: jumlah total, aktif, status Sakit/Dipantau, dan pohon yang belum memiliki tanggal maupun umur tanam. Kartu/daftar pohon dapat difilter menurut kebun, varietas, status, dan kelengkapan data tanam; filter tidak mengubah agregat seluruh scope.
- Pohon Sakit/Dipantau dan data tanam yang belum lengkap ditampilkan pada bagian Perlu diperhatikan dengan identitas pohon serta kebun asal. Pemupukan dan panen adalah riwayat yang berubah, sehingga muncul pada detail sebagai histori, bukan atribut statis.
- Di daftar pohon pada Dashboard Kebun, kartu pohon dengan data penanaman belum lengkap diberi penanda visual dan teks **Data tanam belum lengkap**, konsisten dengan Dashboard Pohon, serta membuka detail pohon untuk melengkapi data. Kekosongan tanggal tanam dan umur tanam menjadi kondisi belum lengkap; jangan menganggap kegagalan pemuatan sebagai data kosong.
- Petani dapat mencetak lembar label QR dari konteks satu kebun. Lembar hanya berisi pohon dalam kebun yang dipilih dan dapat diakses Petani tersebut. Cetak satu pohon dan massal Admin menggunakan aturan cetak lembar yang sama. Label fisik hanya berisi QR dan kode singkat; tata letak ID-1 landscape, proporsi QR, gaya modul tebal DRAFT untuk outdoor, dan posisi kode mengikuti [`TREE_PRINTED_LABEL_SPEC.md`](../design/TREE_PRINTED_LABEL_SPEC.md) pada desktop maupun mobile. Kode dicetak dua baris di kanan QR: awalan kebun 1–3 huruf di atas dan nomor pohon 2 digit (`01–99`) di bawah; nomor urut maksimal 99 per kebun. Pengguna memilih ukuran kertas A3, A3+, A4, atau A5; kartu dipadatkan tanpa celah antarlabel dan diberi satu garis potong tipis bersama. QR tetap memakai token publik acak, bukan kode tampilan atau ID internal. Batas cetak perangkat di tepi lembar tidak boleh ditangani dengan mengecilkan ukuran fisik kartu.
- Tambah pohon Petani hanya meminta kebun dan varietas; ID hash internal dibuat otomatis dan tidak ditampilkan sebagai kode. Data penanaman dilengkapi kemudian melalui detail pohon. Aksi Edit/Hapus kebun ditempatkan pada detail kebun untuk mengurangi salah tekan.
- Mobile mengambil snapshot sesuai penugasan, menyimpan operasi offline, mengirim batch dengan hasil per item, menarik perubahan/tombstone, dan mempertahankan idempotency.
- `sync.access` menjadi target permission Petani untuk bootstrap, push, dan pull dalam scope akun/kebunnya. Permission ini tidak memberi akses ke log sinkronisasi global atau data Petani lain. Runtime harus diselaraskan sebelum UI menyatakan sinkronisasi aktif.
- Cuaca target memakai API prakiraan BMKG berdasarkan kode wilayah Desa tingkat IV. Backend menyelesaikan kode lewat relasi Kebun → Blok → Desa. Semua kebun pada Desa yang sama berbagi prakiraan/cache Desa tersebut; Petani tidak memasukkan koordinat. Dashboard Kebun menampilkan nama Desa, label **Prakiraan BMKG tingkat Desa**, horizon 3 hari, timestamp, dan atribusi **Sumber: BMKG**. Jika kode BMKG tidak tersedia/cocok, tampilkan state kode wilayah belum tersedia tanpa fallback ke koordinat atau lokasi tebakan. Dashboard Petani global tidak menampilkan prakiraan campuran. Cache mengikuti `BMKG_WEATHER_API_SPEC.md`.
- IoT menerima telemetry hanya dari perangkat yang terautentikasi/aktif dan tunduk rate limit. Tidak ada kontrol perangkat fisik dalam scope awal.

## 7. Audit, Trash Bin, dan jadwal

- Audit mencatat create/update/delete/restore/purge dan proses retensi dengan nilai sensitif disamarkan.
- Trash Bin hanya dapat diakses super admin sesuai usulan; pemulihan tersedia dalam masa retensi.
- Purge memeriksa dependensi, memproses turunan lebih dahulu, melewati item yang belum aman, serta membersihkan media setelah database berhasil dipangkas.
- Cuaca diperbarui dengan cache/scheduler sesuai frekuensi BMKG (dua kali sehari) dan batas 60 request/menit/IP; soft-delete dan token kedaluwarsa dibersihkan setiap hari; operasi QR/code massal dijalankan oleh Super Admin berizin.
- Setiap job/operasi mencatat ringkasan sukses, dilewati, dan error tanpa menampilkan secret.

## 8. Usulan Kebijakan Soft Delete dan Pemulihan Menyeluruh

- Target produk: aksi hapus yang diizinkan untuk data bisnis dilakukan sebagai **soft delete**. Hanya `super_admin` yang dapat melihat data terhapus dan menjalankan restore.
- Penerapan untuk “semua data” belum dianggap fakta runtime. Inventarisasi entitas, relasi, media, data audit, token/credential, transaksi histori, dan kebutuhan retensi sebelum memperluas implementasi.
- Data yang wajib dipertahankan secara hukum, keamanan, atau integritas histori dapat dikecualikan dari penghapusan manual; penonaktifan/status arsip dapat menjadi perilaku yang tepat.
- Restore harus memeriksa dependency, permission, scope, uniqueness, dan versi record. Restore tidak otomatis mengembalikan parent/child lain tanpa aturan cascade yang disetujui.
- Penghapusan dan pemulihan selalu dicatat di audit. `super_admin` tidak boleh melewati dependency guard atau menghapus jejak audit.
- Jadwal purge/retensi saat ini (default 30 hari) perlu keputusan ulang sebelum fitur restore menyeluruh dijanjikan; record yang telah dipurge permanen tidak dapat dipulihkan melalui UI.

## 9. Katalog Referensi Wilayah Nasional

- Untuk melengkapi lokasi, target menyimpan Provinsi → Kabupaten/Kota → Kecamatan → Desa dari katalog referensi nasional terstruktur. Pengguna dapat mencari nama Desa, dengan konteks parent ditampilkan untuk membedakan nama yang sama.
- Katalog wajib menyimpan sumber, versi/tanggal efektif, relasi parent, serta proses pembaruan. Sumber dan format kode nasional Desa harus diverifikasi dan disepakati sebelum dipakai.
- Perubahan batas administrasi tidak boleh diam-diam mengubah histori kebun; pemetaan ulang harus diaudit dan mempertahankan identitas historis.
- Kode BMKG tingkat IV yang tepat untuk setiap Desa perlu dipetakan dan diverifikasi terhadap katalog wilayah aktif. Koordinat Desa yang sudah ada tetap dipakai untuk peta, bukan untuk query cuaca BMKG.

## 10. Hal yang perlu dikonfirmasi

1. Kebijakan retensi untuk perubahan wilayah yang dibuat Super Admin.
2. Detail kepemilikan kelompok dan label `ownership_type` yang akan dipakai dalam UI.
3. Apakah perubahan kode varietas harus langsung meregenerasi semua NIK pohon atau hanya saat pohon diperbarui.
4. Field dan unit dosis untuk tiap tipe kegiatan serta validasi agregat panen per grade.
5. Sumber data tren panen dashboard dan rentang/periode default.
6. Scope akses Super Admin terhadap organisasi dan Petani terhadap kebun yang terhubung dengan akunnya.
7. Cetak lembar QR per kebun untuk Petani telah disetujui. Pengelolaan token QR global dan regenerasi token tetap mengikuti izin Super Admin yang berlaku.
8. Entitas mana yang termasuk target soft delete menyeluruh, yang perlu arsip/nonaktif, masa retensi, dan aturan restore dependency.
9. Sumber resmi dan jadwal update katalog administrasi nasional.
10. Mapping kode referensi Desa Durian Farm ke kode wilayah tingkat IV BMKG serta penanganan nama/kode wilayah yang berubah.
11. Algoritma/encoding/panjang ID hash, dukungan pembuatan offline, format kode Desa nasional, dan penyimpanan kebun sebelum Blok dilengkapi.

## 11. Usulan Struktur Navigasi Web dan Label Kode

> Persyaratan UI terkait usulan ini dirinci pada [`PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md`](./PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md) §10 dan [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](../design/WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md) §12. Bagian ini hanya mencatat dampak pada aturan bisnis, bukan mengubah aturan runtime terverifikasi.

- Aksi tambah/buat berada pada konteks halaman terkait, bukan pada navbar global. Ini mengubah penempatan UI saja, bukan aturan create/permission.
- Form awal kebun hanya meminta nama Kebun dan langsung mencatat record tanpa status Draft atau teks nama Desa sementara. Wilayah kanonik, Blok, dan luas m² dilengkapi melalui alur **Lengkapi data**; patokan opsional. Dashboard menandai lokasi belum lengkap. Izin operasi sebelum data lengkap belum diputuskan; tidak ada nomor/kode Kebun pada target.
- Navigasi **Petani** hanya memuat profil dan cakupan Petani; tidak ada kategori pengguna Tenaga Kerja sebagai role terpisah pada versi ini.
- Kode varietas menjadi segmen terakhir kode identifikasi pohon. Field kode pohon legacy perlu direkonsiliasi/dipetakan ke format target; kode kebun/blok input tidak ditambahkan kembali.
- **Aktivitas/Perawatan** Petani memuat Penyiraman, Pemupukan, dan Pruning. Sasaran satu catatan dipilih sebagai per pohon atau per kebun; field mengikuti jenisnya. Penyemprotan, Pembungaan, dan Perkembangan Buah yang sudah tersedia tetap dipertahankan.
- **Panen** menjadi tujuan di Dashboard Kebun dengan bagian **Sesi & catatan panen** dan **Laporan**. Hubungan data sesi, hasil per pohon, kebun, dan periode tetap mengikuti aturan bisnis/API.
- Perubahan navigasi di atas adalah target UI Petani web. Tidak mengubah UI Super Admin dan tidak dengan sendirinya mengubah permission atau perilaku backend.
- ID hash target dan perubahan aturan kode wilayah/pohon berdampak pada backend, API, QR, laporan, SQLite, dan sync; ikuti [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md).
- Menu Organisasi, Pengguna, dan Role & Permission dapat ditempatkan dalam satu tujuan sidebar Super Admin tanpa menyatukan permission pada masing-masing fungsi.
