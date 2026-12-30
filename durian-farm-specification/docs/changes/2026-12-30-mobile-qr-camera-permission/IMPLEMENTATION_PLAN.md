# Implementation Plan: Perbaikan Akses Kamera Pemindai QR di Android

- **Referensi CR**: `CR-2026-12-30-001`
- **Status**: `DRAFT`

## 1. Langkah Pengerjaan

1. Pastikan repository, flavor, dan application ID yang digunakan untuk APK di HP pengguna.
2. Periksa log perangkat dan status izin kamera pada instalasi yang bermasalah, termasuk perilaku setelah izin diberikan dan setelah kembali dari Pengaturan.
3. Rapikan state layar pemindai agar status izin, proses memulai kamera, kamera siap, kamera gagal, dan izin ditolak ditangani secara terpisah.
4. Pastikan scanner dimulai setelah izin tersedia dan lifecycle kamera dibersihkan atau dilanjutkan dengan benar saat layar ditutup, aplikasi berpindah ke latar belakang, atau pengguna kembali dari Pengaturan.
5. Pertahankan pencarian kode pohon manual sebagai jalur alternatif.
6. Verifikasi skenario di bawah pada perangkat Android fisik dan catat hasilnya pada laporan perubahan.

## 2. Kriteria Penerimaan

- Setelah pengguna menyetujui izin kamera, preview kamera muncul dan pemindaian QR dapat dilakukan.
- Jika izin ditolak, aplikasi menjelaskan keadaan izin dan menyediakan langkah pemulihan yang sesuai.
- Jika izin sudah diberikan lewat Pengaturan, kembali ke aplikasi membuat status diperiksa ulang dan pengguna dapat mencoba kamera lagi.
- Jika kamera tidak tersedia atau gagal dimulai, pesan menjelaskan masalah kamera dan tidak keliru menyatakan izin ditolak.
- Pengguna tetap dapat mencari kode pohon secara manual saat kamera tidak tersedia.
- Menutup layar pemindai atau berpindah aplikasi tidak meninggalkan kamera aktif dan tidak membuat pembukaan ulang gagal.

## 3. Skenario Verifikasi Manual

| Skenario | Hasil yang diharapkan |
|---|---|
| Izin diminta pertama kali lalu disetujui | Kamera siap dan QR dapat dipindai. |
| Izin sudah pernah disetujui | Kamera langsung dapat dimulai tanpa pesan izin yang keliru. |
| Izin ditolak | Status ditampilkan dengan jelas; pencarian manual tetap tersedia. |
| Izin diubah menjadi aktif lewat Pengaturan | Saat kembali ke aplikasi, status diperiksa ulang dan kamera dapat dicoba. |
| Kamera sedang dipakai aplikasi lain atau tidak tersedia | Error kamera ditampilkan terpisah dari status izin; pencarian manual tetap tersedia. |
| Keluar dari layar saat kamera aktif lalu membuka kembali | Kamera berhenti saat keluar dan dapat dimulai lagi saat layar dibuka. |

## 4. Catatan Batasan

Rencana ini belum menetapkan penyebab bug. Konfirmasi perangkat, log, dan sumber APK diperlukan agar perubahan diarahkan ke implementasi yang benar.

