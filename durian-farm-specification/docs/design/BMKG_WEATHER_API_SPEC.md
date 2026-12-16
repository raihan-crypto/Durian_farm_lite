# Spesifikasi Integrasi API Cuaca BMKG

- **Status**: `IMPLEMENTED` (migrasi backend & web dari Google Weather API ke Data Prakiraan Cuaca Terbuka BMKG telah diterapkan: `BmkgWeatherProvider`, resolver `Kebun → Blok → Desa (villages.reference_code)`, cache berbagi tingkat Desa + rate limiter konservatif, panel Dashboard Kebun 3 hari dengan atribusi **Sumber: BMKG**, penghapusan provider/config Google Weather, serta verifikasi PHPUnit, Playwright E2E, dan probe live endpoint BMKG pada `33.02.23.2009` & `11.05.07.2004`)
- **Tanggal**: 2026-12-15
- **PRD**: [`../business/PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md)
- **Rancangan UI**: [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](./WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md)
- **Kontrak API aplikasi**: [`../api/API_CONTRACTS_V1.md`](../api/API_CONTRACTS_V1.md)
- **Riwayat spesifikasi Google yang digantikan**: [`GOOGLE_WEATHER_API_SPEC.md`](./GOOGLE_WEATHER_API_SPEC.md)

## 1. Keputusan produk

Provider cuaca target Durian Farm adalah **Data Prakiraan Cuaca Terbuka BMKG**. Sistem memakai kode wilayah administrasi tingkat IV (Desa/Kelurahan) untuk memperoleh prakiraan. Google Weather API tidak lagi menjadi provider target dan tidak boleh dipanggil setelah migrasi dilakukan.

Prakiraan BMKG mencakup seluruh Desa/Kelurahan di Indonesia untuk **3 hari ke depan**, diperbarui **2 kali sehari**, dan dibatasi **60 permintaan per menit per IP**. BMKG mewajibkan atribusi sumber BMKG pada aplikasi. Fitur cuaca tetap merupakan panel pendukung dalam konteks Dashboard Kebun, bukan aplikasi cuaca mandiri.

Keputusan ini menggunakan identitas/kode Desa, bukan koordinat. Kolom koordinat Desa dan UI **Lokasi perwakilan Desa** yang sudah diterapkan tetap dipertahankan untuk peta atau kebutuhan lokasi lain; keduanya tidak menjadi prasyarat cuaca dan tidak perlu dihapus lewat migration.

## 2. Endpoint dan data sumber

- Endpoint dokumentasi data terbuka: `https://www.bmkg.go.id/publik/cuaca/{kode_wilayah_tingkat_iv}`.
- Contoh format kode pada dokumentasi BMKG: `31.71.03.1001`.
- Format data: JSON. Gunakan endpoint dan format resmi yang didokumentasikan BMKG; jangan melakukan scraping halaman web.
- Cakupan: prakiraan tingkat Desa/Kelurahan selama 3 hari, dengan pembaruan data 2 kali sehari.
- Data yang didokumentasikan BMKG mencakup waktu lokal/UTC, suhu (`t`), kelembapan (`hu`), kode dan deskripsi cuaca (`weather`, `weather_desc`), kecepatan/arah angin (`ws`, `wd`), tutupan awan (`tcc`), jarak pandang (`vs_text`), dan waktu produksi prakiraan (`analysis_date`). Gunakan hanya field yang betul-betul tersedia dalam response.
- Dokumentasi akses terbuka menyatakan batas 60 request per menit per IP dan mewajibkan penyebutan BMKG sebagai sumber. Verifikasi respons/ketentuan terbaru saat implementasi.

## 3. Resolusi lokasi per kebun

1. Frontend Durian Farm hanya mengirim `garden_id` ke endpoint internal cuaca.
2. Backend memvalidasi autentikasi, permission, dan akses Petani terhadap kebun.
3. Backend mengikuti relasi kebun aktif → Blok → Desa dan mengambil kode wilayah tingkat IV dari record Desa yang terhubung.
4. Backend memvalidasi kode Desa sesuai format/identitas referensi wilayah yang digunakan dan memastikannya tepat untuk Desa tersebut. Jangan membentuk kode dengan menggabungkan nama atau parent secara tebakan.
5. Jika kode resmi pada `villages.reference_code` belum tersedia atau formatnya belum dapat dipastikan cocok dengan kode BMKG, tampilkan state **Kode wilayah BMKG belum tersedia**. Jangan fallback ke koordinat, GPS perangkat, nama Desa, kode Desa lain, atau hasil geocoding.
6. Jika katalog menggunakan kode administratif yang berbeda, rancang pemetaan eksplisit dan dapat diaudit antara Desa Durian Farm dan kode Desa BMKG. Jangan menimpa `reference_code` lama bila kode itu mempunyai sumber/tujuan lain.
7. Kebun pada Desa yang sama dapat berbagi response/cache BMKG untuk kode Desa yang sama. Cache harus dibatasi scope dan key-nya menyertakan kode/identitas Desa serta endpoint/jenis prakiraan.
8. Pemindahan kebun ke Desa lain otomatis mengubah kode lokasi cuaca pada request berikutnya dan tidak boleh menampilkan cache Desa sebelumnya.

Tidak diperlukan input koordinat untuk Petani atau koordinat Desa untuk mengambil cuaca BMKG. Koordinat desa yang sudah ada boleh tetap digunakan oleh peta lokasi, dengan label presisi/provenance sesuai spesifikasi wilayah; jangan kirimkannya ke endpoint cuaca BMKG.

## 4. Integrasi backend dan keamanan

- Panggilan ke BMKG dilakukan melalui backend Durian Farm. Frontend tidak memanggil provider langsung; pola ini menjaga scope kebun, mengendalikan cache, dan mencegah request berulang dari setiap komponen.
- Pertahankan endpoint internal Durian Farm yang sudah digunakan (`GET /api/v1/weather`, `/latest`, `/forecast`, `POST /fetch`) jika response dapat disesuaikan secara backward-compatible. Endpoint internal hanya menerima identitas kebun/filter yang memang didukung, bukan koordinat atau kode BMKG arbitrary dari Petani.
- Petakan response BMKG ke DTO/resource internal stabil. Jangan membuat UI bergantung pada struktur JSON mentah BMKG.
- Terapkan koneksi HTTPS, timeout, retry terbatas untuk gangguan sementara, backoff, deduplikasi request bersamaan, serta rate limiting internal yang konservatif di bawah batas BMKG.
- Catat latency, status provider, kegagalan, cache hit/miss, dan waktu analisis/update tanpa menyimpan token, secret, atau payload berlebihan.
- Error provider, response kosong, kode wilayah tidak dikenal, timeout, dan HTTP 429 tidak boleh menggagalkan dashboard atau operasi kebun lainnya. Hindari retry agresif saat rate-limited.
- Jangan mengirim Google API key atau menyiapkan Google billing untuk fitur cuaca BMKG. Hapus konfigurasi/runtime Google Weather yang tidak lagi digunakan setelah migrasi terbukti, tetapi jangan menghapus credential lain yang mungkin dipakai Maps/fitur berbeda.

## 5. Cache dan frekuensi pembaruan

- Cache response per kode Desa dan jenis endpoint agar beberapa kebun di Desa sama tidak memanggil BMKG berulang kali.
- Data BMKG diperbarui 2 kali sehari. Hindari refresh pada setiap render, polling UI, atau setiap pergantian halaman; cache/scheduler harus menghormati frekuensi data dan batas 60 request/menit/IP.
- Tetapkan TTL dan jadwal refresh berdasarkan waktu `analysis_date`/waktu lokal dari response dan jadwal publikasi BMKG yang diverifikasi saat implementasi. Jika waktu publikasi tidak stabil atau tidak diketahui, gunakan TTL konservatif serta tampilkan timestamp data sumber secara jujur.
- Simpan `source = 'bmkg'`, kode/identitas Desa, waktu analisis sumber, dan waktu pengambilan agar freshness dapat dijelaskan. Jangan menyebut data real-time; ini adalah prakiraan dengan refresh dua kali sehari.
- Jangan melabeli response Google lama sebagai data BMKG. Setelah migrasi, bersihkan atau tandai record cache Google lama sesuai mekanisme retensi yang aman dan tanpa menghapus catatan domain yang bukan cache cuaca.
- Dokumentasi BMKG yang dirujuk di sini menyatakan atribusi dan batas akses; verifikasi aturan retensi/penyimpanan penuh dari ketentuan resmi yang berlaku sebelum menyimpan payload mentah. Simpan hanya field yang diperlukan untuk fitur dan hindari arsip historis tanpa kebutuhan.

## 6. UX Dashboard Kebun

- Cuaca hanya tampil pada Dashboard Kebun yang sedang dibuka. Dashboard Petani global tidak menampilkan gabungan prakiraan lintas Desa.
- Tampilkan nama Kebun dan nama Desa sebagai lokasi prakiraan, kondisi/deskripsi BMKG, waktu prakiraan lokal, serta waktu pembaruan aplikasi bila tersedia.
- Gunakan label **Prakiraan BMKG tingkat Desa** agar jelas bahwa data berlaku untuk wilayah administrasi Desa, bukan pengukuran langsung di kebun.
- Tampilkan horizon **3 hari** yang disediakan BMKG. Kelompokkan periode/tanggal dengan jelas mengikuti bentuk data yang benar-benar dikembalikan; jangan menjanjikan 5 atau 10 hari.
- Cantumkan atribusi yang terlihat: **Sumber: BMKG** (atau penyebutan BMKG yang jelas dan tidak menyiratkan dukungan/endorsement lain).
- State yang wajib:
  - **Memuat** dengan indikator sederhana, tidak memblokir panel lain.
  - **Tersedia** dengan prakiraan dan waktu sumber.
  - **Kode wilayah BMKG belum tersedia** jika Desa tidak memiliki kode cocok.
  - **Data prakiraan belum tersedia** jika BMKG tidak mengembalikan data untuk kode itu.
  - **Gagal memuat** dengan pesan ringkas dan tombol **Coba lagi** yang diberi cooldown.
  - **Data lama/cache** dengan timestamp yang jujur.
- Jangan menampilkan kondisi saat ini seolah observasi real-time bila endpoint yang tersedia berisi prakiraan.
- Lokasi koordinat yang tersimpan untuk fitur peta tidak perlu ditampilkan pada panel cuaca.

## 7. Dampak migration, kode, dan kompatibilitas

- Migration koordinat Desa (`latitude`, `longitude`, `coordinate_source`) sudah dilaporkan berjalan lokal. Jangan membuat migration penghapusan untuk perpindahan ke BMKG; koordinat tetap berguna untuk peta dan mempertahankan data yang sudah diinput.
- Verifikasi kode resmi Desa BMKG terhadap skema/katalog aktual. Jika mapping eksplisit diperlukan, desain kolom relasi/kode tambahan secara aditif dan dokumentasikan asal datanya; jangan menafsirkan ulang kolom `reference_code` tanpa bukti.
- Resolver lokasi cuaca berubah dari koordinat Desa menjadi kode BMKG Desa. Hentikan ketergantungan provider cuaca pada koordinat Desa, tetapi pertahankan permission/UI koordinat sebagai fitur peta terpisah.
- Pertahankan bentuk endpoint Durian Farm dan kompatibilitas web selama memungkinkan. Perbarui metadata provider, sumber, label lokasi, unit, dan error code agar mencerminkan BMKG.
- Periksa semua konsumen endpoint cuaca sebelum mengubah field yang dipakai. Mobile dan offline sync tidak diubah kecuali ditemukan ketergantungan nyata; jika terdampak, jelaskan dan sinkronkan kontraknya.
- Perbarui Data Dictionary/ERD/API contracts hanya jika struktur atau kontrak internal memang berubah; tandai klaim implementasi dengan status yang sesuai dan jangan mencampur status target dengan fakta runtime.

## 8. Kriteria penerimaan

- Provider cuaca yang dipanggil adalah endpoint Data Terbuka BMKG yang resmi, bukan Google dan bukan scraping.
- Backend memetakan kebun ke kode Desa tingkat IV yang benar melalui Blok → Desa.
- Koordinat, nama lokasi arbitrary, dan kode BMKG arbitrary dari klien tidak dapat menentukan lokasi cuaca.
- Desa tanpa kode BMKG valid memperoleh state yang jelas tanpa fallback lokasi.
- Dua kebun dengan kode BMKG Desa yang sama dapat berbagi cache; kebun yang pindah Desa tidak menampilkan cache lama.
- Prakiraan menampilkan horizon 3 hari, atribusi BMKG, timestamp sumber, dan tidak mengklaim data real-time.
- Cache, refresh, retry, dan cooldown menjaga penggunaan di bawah batas provider 60 request/menit/IP.
- UI hanya berada di Dashboard Kebun dan kegagalan provider tidak menghalangi fitur kebun lain.
- Data/kode koordinat Desa yang sudah tersimpan tidak dihapus karena tidak lagi dipakai untuk cuaca.
- Uji fixture mencakup kode tidak dikenal, response kosong, cache, 429, timeout, scope Petani, dan pergantian Desa.
- Uji live dilakukan jika akses jaringan/API tersedia; jika belum, laporkan eksplisit bahwa uji fixture bukan verifikasi live.

## 9. Sumber resmi

- [BMKG Data Prakiraan Cuaca](https://www.bmkg.go.id/data/prakiraan-cuaca)
- [BMKG Ketentuan Penggunaan](https://www.bmkg.go.id/ketentuan-penggunaan)
- [Contoh integrasi resmi BMKG](https://github.com/infoBMKG/data-cuaca)
