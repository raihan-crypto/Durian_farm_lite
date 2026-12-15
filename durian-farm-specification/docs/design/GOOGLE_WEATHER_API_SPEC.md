# Catatan Migrasi Provider Cuaca Google

- **Status**: `SUPERSEDED`
- **Tanggal**: 2026-12-15

Dokumen ini sudah tidak menjadi acuan provider cuaca aktif. Keputusan produk terbaru memilih Data Prakiraan Cuaca Terbuka BMKG. Gunakan [`BMKG_WEATHER_API_SPEC.md`](./BMKG_WEATHER_API_SPEC.md) untuk provider, kode wilayah Desa, endpoint, cache, atribusi, UX, dan kriteria penerimaan.

## Riwayat

Integrasi Google Weather API pernah menjadi target dan dilaporkan telah diterapkan pada backend/web, dengan verifikasi menggunakan fixture/mock. Panggilan live Google Cloud belum diverifikasi. Konfigurasi Google Weather tidak lagi menjadi persyaratan target fitur cuaca BMKG.

Kolom koordinat Desa dan UI pengelolaannya sudah dilaporkan diterapkan. Data tersebut dipertahankan untuk peta/kebutuhan lokasi lain, tetapi tidak digunakan untuk menentukan prakiraan cuaca BMKG.
