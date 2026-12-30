# Impact Analysis: Perbaikan Akses Kamera Pemindai QR di Android

- **Referensi CR**: `CR-2026-12-30-001`
- **Tingkat Risiko**: `Medium`
- **Tanggal**: `2026-12-30`

## 1. Analisis Dampak per Lapisan

| Lapisan | Terdampak? | Ringkasan Dampak | Risiko & Mitigasi |
|---|---|---|---|
| **Business Rules** | Tidak | Aturan pencarian pohon lewat QR atau kode manual tidak berubah. | Pastikan kegagalan kamera tidak menghilangkan akses pencarian manual. |
| **Database MariaDB** | Tidak | Tidak ada perubahan skema atau data. | Tidak ada migrasi. |
| **Database SQLite Mobile** | Tidak | Tidak ada perubahan penyimpanan lokal. | Tidak ada migrasi. |
| **API `/api/v1` & Sync** | Tidak | Pemindaian tetap meneruskan kode yang ditemukan ke alur pencarian yang ada. | Tidak mengubah kontrak API. |
| **Filament / Web** | Tidak | Bug yang dilaporkan hanya pada pemakaian kamera di HP. | Tidak ada perubahan web. |
| **Mobile Flutter** | Ya | Perlu meninjau permintaan izin, status izin, inisialisasi scanner, dan siklus hidup layar kamera. Ada implementasi di `durian-farm-api/mobile` dan `durian-farm-mobile`; sumber APK harus dipastikan. | Bedakan izin ditolak, izin diberikan, kamera sedang memulai, dan kamera gagal. Uji di perangkat fisik. |
| **Security & Tenant** | Tidak | Akses kamera hanya untuk pemindaian QR; tidak mengubah autentikasi atau batas tenant. | Jangan meminta izin kamera di luar tindakan pemindaian. |

## 2. Bukti Awal dari Repository

- Pada `durian-farm-mobile/lib/ui/features/qr/qr_scanner_screen.dart`, tombol mengubah `_cameraActive` menjadi `true`, lalu widget `MobileScanner` ditampilkan. Teks penanganan error meminta pengguna memeriksa izin, tetapi alur yang terlihat belum membedakan status izin dengan kegagalan kamera lainnya.
- Pada `durian-farm-api/mobile/lib/ui/features/qr/qr_scanner_screen.dart`, `MobileScanner` dipasang langsung dan tidak terlihat penanganan error khusus pada bagian yang diperiksa.
- Kedua lokasi perlu dicocokkan dengan source dan varian APK yang terpasang. Pemeriksaan repository saja belum menunjukkan hasil izin Android pada perangkat pengguna.

## 3. Backward Compatibility
Perubahan hanya menyentuh alur kamera di klien Flutter. Alur pencarian kode manual dan format kode yang sudah digunakan harus tetap berfungsi. Tidak ada perubahan API atau format data lokal yang direncanakan.

## 4. Strategi Rollback
Jika perubahan alur kamera menyebabkan pemindaian atau halaman QR bermasalah, kembalikan perubahan pada layar pemindai ke revisi sebelumnya. Pertahankan jalur pencarian manual agar pengguna tetap dapat membuka data pohon.

## 5. Repository yang Benar-Benar Perlu Diubah

- `durian-farm-specification`: menyimpan permintaan, analisis, dan rencana perbaikan.
- Satu repository Flutter yang terbukti menjadi sumber APK pengguna: perbaiki layar pemindai di sana. Repository implementasi lainnya hanya perlu diubah bila memang menjadi sumber build atau diwajibkan menjaga paritas klien.

## 6. Status Verifikasi

Belum diuji pada perangkat pengguna. Belum ada perubahan kode dalam dokumen ini. Penyebab dan repository sumber APK harus dikonfirmasi sebelum implementasi.

