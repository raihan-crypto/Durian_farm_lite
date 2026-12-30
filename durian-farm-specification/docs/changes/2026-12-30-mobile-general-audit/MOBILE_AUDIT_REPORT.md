# Laporan General Check-up Aplikasi Mobile

- **Tanggal**: `2026-12-30`
- **Cakupan**: audit statis source Flutter di `durian-farm-api/mobile` (repo mobile aktif menurut `durian-farm-specification/AGENTS.md`) dan `durian-farm-mobile` (repo ekstraksi yang masih berstatus planned).
- **Metode**: membaca source, konfigurasi Android, dependensi, dan dokumentasi terkait. Tidak ada source code yang diubah dan test tidak dijalankan.
- **Status**: temuan awal; perlu verifikasi pada perangkat dan build yang benar-benar dipakai.

## Ringkasan

Ada beberapa risiko bug yang layak diprioritaskan. Yang paling serius adalah cache lokal belum terikat konsisten ke akun pada aplikasi mobile aktif. Ada pula masalah kamera yang sesuai dengan laporan pengguna, konfigurasi alamat API release pada repo ekstraksi, serta beberapa jalur error yang dapat membuat layar atau form gagal pulih dengan baik.

## Temuan

### M-01 — Data cache lokal tidak dibatasi ke akun aktif pada aplikasi mobile aktif

- **Prioritas**: `P1 — verifikasi dan tangani lebih dahulu`
- **Lokasi**: `durian-farm-api/mobile/lib/data/repositories/offline_sync_repository.dart:545-625, 607-625`; `durian-farm-api/mobile/lib/data/repositories/auth_repository.dart`
- **Bukti**: layar kebun, pohon, produk, dan sesi panen membaca tabel lokal tanpa pemeriksaan pemilik cache. Pada repo mobile aktif, `getGardens`, `getTrees`, `findTreeByQrOrCode`, `getProducts`, dan `getHarvestSessionsForGarden` tidak membatasi hasil ke akun yang sedang login. Logout mempertahankan SQLite untuk menjaga catatan offline.
- **Dampak yang mungkin**: jika perangkat dipakai akun berbeda, data yang tersisa dari akun sebelumnya berpotensi terlihat atau dipakai saat membuat catatan baru. Dampak nyata bergantung pada alur penggunaan multi-akun dan isi database perangkat.
- **Tindak lanjut**: audit akun berganti dan instalasi lama secara khusus; tetapkan aturan cache owner untuk seluruh tabel master dan jalur pencarian QR. Jangan menghapus antrean offline tanpa kebijakan pemulihan data.

### M-02 — Pemindai QR tidak menangani error kamera dengan baik pada repo mobile aktif

- **Prioritas**: `P1 — fitur pemindaian utama, dilaporkan terjadi di perangkat`
- **Lokasi**: `durian-farm-api/mobile/lib/ui/features/qr/qr_scanner_screen.dart:63-80`
- **Bukti**: `MobileScanner` dipasang langsung; pada kode layar yang diperiksa tidak ada alur eksplisit untuk status izin, error scanner, atau retry setelah izin diberikan. Ini sejalan dengan gejala yang dilaporkan, tetapi belum membuktikan akar masalah kamera.
- **Dampak yang mungkin**: pemindaian QR gagal atau pengguna tidak mendapat petunjuk pemulihan yang tepat. Pencarian kode manual tersedia sebagai alternatif.
- **Tindak lanjut**: konfirmasi APK yang terpasang, catat status izin dan log perangkat, lalu verifikasi grant, deny, kembali dari Pengaturan, dan buka ulang kamera.

### M-03 — Release dari repo ekstraksi dapat memakai alamat API kosong

- **Prioritas**: `P1 jika repo ekstraksi dipakai untuk APK release`
- **Lokasi**: `durian-farm-mobile/lib/data/services/session_storage.dart:154-164`
- **Bukti**: `productionBaseUrl` berasal dari `String.fromEnvironment('API_BASE_URL')`; pada mode release `getBaseUrl()` selalu mengembalikan nilai tersebut, termasuk saat kosong. Nilai base URL yang disimpan dari layar login tidak dibaca pada release.
- **Dampak yang mungkin**: build release tanpa `--dart-define=API_BASE_URL=...` tidak memiliki host API yang valid, dan perubahan URL lewat layar login tidak menyelesaikannya. Temuan ini tidak berlaku bila APK dibuat dari repo aktif `durian-farm-api/mobile` yang memiliki mekanisme base URL berbeda.
- **Tindak lanjut**: pastikan repo sumber APK dan perintah build release; validasi URL produksi sebelum request login dan pastikan memakai HTTPS.

### M-04 — Pemulihan sesi saat startup tidak menangani kegagalan storage pada repo ekstraksi

- **Prioritas**: `P2`
- **Lokasi**: `durian-farm-mobile/lib/main.dart:96-103`
- **Bukti**: `_restoreSession()` memanggil `restoreSession()` sebelum blok penanganan error. Jika secure storage atau SharedPreferences melempar error, `_restoring` tidak diubah menjadi `false`.
- **Dampak yang mungkin**: pengguna bisa tertahan di indikator loading atau aplikasi berakhir dengan error startup. Repo aktif memiliki try/catch untuk pemulihan antrean, tetapi pemanggilan pemulihan sesi juga perlu dipastikan aman pada kondisi storage gagal.
- **Tindak lanjut**: uji storage tidak tersedia/rusak dan pastikan UI dapat berakhir pada keadaan login atau error yang bisa dicoba ulang.

### M-05 — Kegagalan pemilih kamera/galeri tidak ditangani di form aktivitas

- **Prioritas**: `P2`
- **Lokasi**: `durian-farm-mobile/lib/ui/features/activities/activity_form_screen.dart:120-129`
- **Bukti**: pemanggilan `ImagePicker.pickImage()` tidak dibungkus penanganan error.
- **Dampak yang mungkin**: pembatalan normal aman, tetapi error platform atau kegagalan akses file tidak menampilkan pesan pemulihan yang jelas.
- **Tindak lanjut**: verifikasi kamera, galeri, izin ditolak, dan pembatalan picker; tampilkan kegagalan tanpa menutup form atau menghilangkan isian.

### M-06 — Beberapa angka opsional divalidasi lemah sebelum dikonversi

- **Prioritas**: `P2`
- **Lokasi**: `durian-farm-mobile/lib/ui/features/activities/activity_form_screen.dart:141-210, 514-565`
- **Bukti**: jumlah bunga dan buah opsional dikonversi memakai `int.parse()` tetapi field tidak memiliki validator angka. Beberapa field pengukuran hanya memeriksa apakah setidaknya satu nilai diisi, lalu menggunakan `double.parse()` saat simpan.
- **Dampak yang mungkin**: masukan yang tidak dapat diparse lolos validasi form lalu gagal saat simpan. Error ditampilkan sebagai teks exception mentah dan catatan tidak tersimpan.
- **Tindak lanjut**: validasi angka pada field, beri batas nilai/satuan yang sesuai aturan bisnis, dan tampilkan pesan yang dapat dipahami pengguna.

### M-07 — API request tidak memiliki batas waktu eksplisit

- **Prioritas**: `P2`
- **Lokasi**: `durian-farm-mobile/lib/data/services/api_client.dart:20-121` dan metode upload foto di file yang sama
- **Bukti**: request login, bootstrap, sinkronisasi, dan upload menunggu hasil HTTP tanpa timeout yang terlihat di client.
- **Dampak yang mungkin**: jaringan lapangan yang macet dapat membuat indikator proses tertahan lama dan item tetap terasa sedang diproses.
- **Tindak lanjut**: tetapkan timeout yang cocok untuk request JSON dan upload, lalu pastikan kegagalan timeout mengembalikan antrean ke status yang dapat dicoba ulang.

### M-08 — HTTP tanpa TLS diizinkan pada manifest repo mobile aktif

- **Prioritas**: `P2 — risiko keamanan konfigurasi`
- **Lokasi**: `durian-farm-api/mobile/android/app/src/main/AndroidManifest.xml:5-9`
- **Bukti**: atribut aplikasi menetapkan `android:usesCleartextTraffic="true"`.
- **Dampak yang mungkin**: aplikasi dapat mengirim kredensial dan data melalui HTTP bila base URL dikonfigurasi tanpa HTTPS. Izin ini tidak membuktikan bahwa server produksi saat ini memakai HTTP.
- **Tindak lanjut**: pastikan endpoint cPanel memakai HTTPS dan evaluasi penghapusan izin cleartext untuk build release.

### M-09 — Spesifikasi migrasi SQLite tertinggal dari implementasi

- **Prioritas**: `P3 — dokumentasi dan risiko pemeliharaan`
- **Lokasi**: `durian-farm-specification/docs/database/MOBILE_SQLITE_SCHEMA.md:47-50`; `durian-farm-mobile/lib/data/local/local_database.dart:20`
- **Bukti**: dokumen menyebut `currentVersion = 2`, sementara implementasi repo ekstraksi menyatakan `currentVersion = 3`.
- **Dampak yang mungkin**: pembaca dapat salah memahami urutan migrasi atau mengira versi database pada perangkat berbeda.
- **Tindak lanjut**: sinkronkan dokumen dengan migrasi aktual setelah memeriksa versi database pada repo mobile aktif juga.

## Prioritas Pemeriksaan Berikutnya

1. Pastikan APK berasal dari `durian-farm-api/mobile` atau `durian-farm-mobile`.
2. Periksa isolasi data cache saat logout, login kembali, dan berganti akun pada perangkat yang sama.
3. Reproduksi kamera pada HP pengguna sambil mengambil log Android dan memeriksa perubahan izin.
4. Pastikan URL API release benar-benar HTTPS dan tersedia pada build yang dipakai.
5. Periksa skenario picker foto, angka tidak valid, jaringan lambat, dan storage startup.

## Batas Audit

Audit ini hanya membaca repository. Tidak menjalankan Flutter analyzer, test, build, API di cPanel, maupun aplikasi di perangkat fisik. Karena itu, temuan adalah hasil inspeksi statis dan belum menjadi konfirmasi bahwa setiap gejala terjadi pada APK pengguna.

