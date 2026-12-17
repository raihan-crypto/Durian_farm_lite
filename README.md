# Durian Farm Monorepo

Repository terpusat untuk ekosistem **Sistem Informasi Manajemen Perkebunan Durian**.

## Struktur Direktori

| Direktori | Deskripsi | Teknologi Utama |
| :--- | :--- | :--- |
| [`durian-farm-api`](./durian-farm-api) | Backend REST API (`/api/v1`), sinkronisasi offline, IoT ingest, dan panel admin (`/admin`) | Laravel 13, Filament 5, Sanctum 4, MariaDB |
| [`durian-farm-specification`](./durian-farm-specification) | Dokumentasi arsitektur, kontrak API, aturan bisnis, ERD, standar pengembangan, dan laporan audit | Markdown (`SPEC_VERSION`) |
| [`durian-farm-mobile`](./durian-farm-mobile) | Aplikasi mobile operasional lapangan dengan dukungan offline-first sync | Flutter, Dart |
| [`durian-farm-web`](./durian-farm-web) | Web dashboard monitoring dan analitik perkebunan | React 19, TypeScript, Vite |

## Deploy ke cPanel

Repository ini memakai `.cpanel.yml` dan `deploy-cpanel.sh` untuk menyalurkan frontend ke `public_html` dan backend Laravel ke folder privat API. Hasil build frontend di `durian-farm-web/dist/` ikut disimpan di Git agar cPanel tidak perlu Node.js saat deploy.

Sebelum mendorong perubahan frontend, buat ulang hasil production build dengan URL API production, lalu commit source dan folder `dist/` bersama-sama:

```bash
cd durian-farm-web
VITE_API_BASE_URL=https://api.durian.giotee.com npm run build
```

Di cPanel, pilih **Git Version Control → Manage → Pull or Deploy → Update from Remote → Deploy HEAD Commit**. Skrip deploy menjalankan instalasi Composer dan migrasi Laravel; skrip mempertahankan `.env`, `vendor`, storage, dan entry point API khusus yang sudah ada di hosting.
