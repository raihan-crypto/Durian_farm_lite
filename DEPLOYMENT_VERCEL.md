# Panduan Deployment Durian Farm ke Vercel (Monorepo)

Dokumen ini menjelaskan arsitektur dua proyek Vercel terpisah dari monorepo Durian Farm:
1. **Frontend (`durian-farm-web`)** — Static Vite + React SPA.
2. **Backend (`durian-farm-api`)** — Stateless HTTP Container (Laravel 13 + FrankenPHP 8.3 via `Dockerfile.vercel`).

> **Aturan Keselamatan Utama**
> - Jangan pernah menyimpan `.env`, `APP_KEY`, password database, atau token API di repository maupun di dalam image Docker.
> - Gunakan database MariaDB staging terpisah untuk Preview Deployment; jangan pernah menghubungkan Preview ke database Production.
> - Jangan menjalankan `php artisan migrate --force` otomatis pada startup container, dan jangan pernah menjalankan `migrate:fresh` atau seeder E2E pada database staging/production.

---

## 1. Proyek Vercel #1 — Frontend (`durian-farm-web`)

| Pengaturan | Nilai |
|---|---|
| **Root Directory** | `durian-farm-web` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Install Command** | Autodetect (`npm install` / `npm ci`) |
| **SPA Routing** | `durian-farm-web/vercel.json` (`/(.*) -> /index.html`) |

### Environment Variables Frontend (Vercel Dashboard / CLI)

- `VITE_API_BASE_URL`
  - **Preview**: `https://[HOST_API_PREVIEW_ATAU_STAGING]` *(tanpa trailing slash dan **tanpa** `/api/v1`, karena `src/api/client.ts` menambahkan `/api/v1/...` secara otomatis)*
  - **Production**: `https://[HOST_API_PRODUCTION]`
- `VITE_APP_NAME`
  - `Durian Farm Web`

> Jangan menaruh secret apa pun pada variabel berprefiks `VITE_*` karena seluruh variabel `VITE_*` dibundel ke JavaScript publik di browser.

---

## 2. Proyek Vercel #2 — Backend Laravel (`durian-farm-api`)

| Pengaturan | Nilai |
|---|---|
| **Root Directory** | `durian-farm-api` |
| **Framework Preset** | `Container` (`durian-farm-api/vercel.json` + `Dockerfile.vercel`) |
| **Runtime** | FrankenPHP (`php 8.3`, Caddy document root `/app/public`, non-root `www-data`, port dinamis `:{$PORT:80}`) |
| **Health Check** | `GET /up` |

### Daftar Environment Variables Backend (Tanpa Nilai Rahasia)

Setel terpisah untuk scope **Preview** (database & storage staging) dan **Production** (database & storage production):

| Variabel | Catatan Konfigurasi |
|---|---|
| `APP_NAME` | Nama aplikasi (mis. `Durian Farm API`) |
| `APP_ENV` | `production` (untuk runtime container yang aman; bedakan isolasi data lewat kredensial DB/storage per environment Vercel) |
| `APP_KEY` | Kunci `base64:...` yang stabil dan **berbeda** antara Preview dan Production |
| `APP_DEBUG` | `false` |
| `APP_URL` | Origin HTTPS API (Preview vs Production) |
| `LOG_CHANNEL` | `stderr` |
| `LOG_LEVEL` | `info` (atau `warning` di production) |
| `DB_CONNECTION` | `mariadb` |
| `DB_HOST` | Host layanan MariaDB terkelola/eksternal |
| `DB_PORT` | Port MariaDB (umumnya `3306`) |
| `DB_DATABASE` | Nama database (`staging` untuk Preview, `production` untuk Production) |
| `DB_USERNAME` | User database dengan hak minimum yang dibutuhkan aplikasi |
| `DB_PASSWORD` | Secret password database |
| `MYSQL_ATTR_SSL_CA` | `/etc/ssl/certs/ca-certificates.crt` (atau path CA bundle penyedia MariaDB untuk koneksi TLS terverifikasi) |
| `CORS_ALLOWED_ORIGINS` | Daftar origin frontend dipisahkan koma, tanpa trailing slash (mis. URL Preview/Production `durian-farm-web`) |
| `CORS_ALLOWED_ORIGIN_PATTERNS` | Opsional: regex ketat khusus subdomain Preview proyek Vercel Anda (jangan gunakan wildcard bebas) |
| `SESSION_DRIVER` | `database` atau `cookie` / `redis` (API `/api/v1` memakai Bearer token Sanctum; Filament `/admin` memakai session) |
| `CACHE_STORE` | `database` atau `redis` (jangan `file` di container stateless) |
| `QUEUE_CONNECTION` | `database` / `redis` (dengan worker terpisah) atau `sync` jika tanpa worker eksternal |
| `FILESYSTEM_DISK` | `s3` (object storage S3-compatible seperti AWS S3, Cloudflare R2, Supabase S3) |
| `DURIAN_UPLOAD_DISK` | `s3` (digunakan oleh upload foto pohon, aktivitas, dan varietas) |
| `AWS_ACCESS_KEY_ID` | Access key object storage |
| `AWS_SECRET_ACCESS_KEY` | Secret key object storage |
| `AWS_DEFAULT_REGION` | Region bucket (mis. `auto` pada Cloudflare R2 atau `ap-southeast-1` pada AWS S3) |
| `AWS_BUCKET` | Nama bucket (`staging` vs `production`) |
| `AWS_ENDPOINT` | Endpoint API S3-compatible (wajib bila memakai R2/MinIO/Supabase S3) |
| `AWS_URL` | Base URL publik CDN/bucket untuk pembacaan foto |
| `AWS_USE_PATH_STYLE_ENDPOINT` | `false` (atau `true` bila diwajibkan provider S3-compatible) |

---

## 3. Penyimpanan Media, Queue, dan Scheduler di Lingkungan Stateless

1. **Object Storage Foto/Media (`DURIAN_UPLOAD_DISK=s3`)**
   - Upload foto pohon (`TreePhotoController`, `TreeController`, Filament `TreeResource`) dan foto aktivitas (`ActivityPhotoController` / `PhotoStorageService`) telah diselaraskan memakai `config('durian.uploads.disk')` + paket `league/flysystem-aws-s3-v3`.
   - Jangan gunakan disk `public`/`local` di Vercel karena filesystem container bersifat ephemeral.
2. **Queue Worker (`FetchGardenWeatherJob`)**
   - Jangan menjalankan `php artisan queue:work` panjang di dalam HTTP container Vercel.
   - Pilih salah satu:
     - Jalankan worker terpisah (VPS/container worker) yang terhubung ke MariaDB/Redis yang sama, **atau**
     - Setel `QUEUE_CONNECTION=sync` bila jumlah kebun masih kecil dan eksekusi cuaca sinkron muat dalam batas timeout HTTP Vercel.
3. **Laravel Scheduler (`routes/console.php`)**
   - Tugas terjadwal saat ini:
     - `durian:sync-weather` (`hourly`)
     - `durian:prune-soft-deleted` (`daily`)
     - `sanctum:prune-expired --hours=24` (`daily`)
   - Container Vercel tidak menjalankan `php artisan schedule:work` terus-menerus, dan Vercel Hobby membatasi Cron maksimal 1x/hari. Jalankan scheduler dari host worker terpisah atau pemicu cron terautentikasi sesuai paket layanan.

---

## 4. Prosedur Migration Database (Langkah Release Terpisah)

Migration **tidak** dijalankan saat container boot. Sebelum menjalankan migration pada staging atau production:
1. Ambil backup penuh database MariaDB (`mysqldump` / snapshot terkelola) dan verifikasi backup dapat dibaca.
2. Tinjau daftar migration pending:
   ```bash
   php artisan migrate:status
   ```
3. Setelah mendapat persetujuan eksplisit pemilik proyek, jalankan migration dari runner release yang aman ke database target:
   ```bash
   php artisan migrate --force
   ```
4. Jika terjadi kegagalan skema/aplikasi, rollback batch terakhir secara terkontrol (`php artisan migrate:rollback --step=1`) atau pulihkan dari snapshot backup.
