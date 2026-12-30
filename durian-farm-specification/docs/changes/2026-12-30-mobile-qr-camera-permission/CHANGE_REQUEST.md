# Change Request: Perbaikan Akses Kamera Pemindai QR di Android

- **ID**: `CR-2026-12-30-001`
- **Kategori**: `Medium`
- **Pemohon**: Pengguna aplikasi
- **Tanggal**: `2026-12-30`
- **Status**: `PROPOSED`

## 1. Permintaan Asli (Bahasa Sehari-hari)
> “Di HP sudah diizinkan untuk menggunakan kamera, tetapi setelah diizinkan malah tidak bisa digunakan dan muncul tulisan mohon izinkan kamera untuk mengakses.”

## 2. Ringkasan Kebutuhan Teknis
Perbaiki alur pemindai QR agar status izin kamera yang sudah diberikan dikenali dan kamera dapat mulai digunakan. Tampilkan pesan yang sesuai dengan keadaan izin, proses inisialisasi kamera, atau kegagalan perangkat. Pengguna tetap harus dapat mencari kode pohon secara manual saat kamera tidak bisa digunakan.

Penyebab pasti belum terverifikasi pada perangkat pengguna. Kemungkinan yang perlu diperiksa mencakup urutan permintaan izin dan inisialisasi kamera, pembaruan status izin setelah kembali dari Pengaturan, serta siklus hidup kamera pada layar.

## 3. Repository yang Diperkirakan Terdampak
- [x] `durian-farm-specification`
- [x] `durian-farm-api` — terdapat klien Flutter pada `mobile/`; pastikan apakah ini sumber build yang dipakai pengguna
- [ ] `durian-farm-web`
- [x] `durian-farm-mobile` — terdapat implementasi Flutter pemindai QR; pastikan apakah ini sumber build yang dipakai pengguna

## 4. Batasan & Risiko Awal
- Apakah mengubah schema database? `Tidak`
- Apakah breaking change terhadap API `/api/v1` atau klien mobile lama? `Tidak diperkirakan`
- Apakah memengaruhi autentikasi, RBAC, atau multi-tenancy? `Tidak`
- Akar masalah belum terbukti; jangan menganggap teks izin yang terlihat sebagai bukti bahwa izin Android masih ditolak.
- Perlu memastikan repositori dan varian aplikasi yang benar-benar dipakai untuk membuat APK sebelum implementasi.

## 5. Persetujuan (Wajib untuk Large / Breaking / Risiko Tinggi)
Tidak diperlukan untuk kategori ini.

