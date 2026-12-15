# Spesifikasi Sesi Login Web dan Login Harian

- **Status**: `IMPLEMENTED` (diterapkan dan diverifikasi pada `durian-farm-api` dan `durian-farm-web`)
- **Tanggal**: 2026-12-15
- **Cakupan**: Panel web `super_admin` dan `petani`
- **PRD**: [`../business/PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md)
- **Aturan bisnis target**: [`../business/BUSINESS_RULES_PRODUCT_DRAFT.md`](../business/BUSINESS_RULES_PRODUCT_DRAFT.md)

## 1. Tujuan

Mengakhiri sesi aktif saat pengguna meninggalkan perangkat tanpa aktivitas, sekaligus menghindari pengguna memasukkan ulang username dan password berulang kali pada hari yang sama. Ketentuan ini berlaku untuk panel web Admin dan Petani.

## 2. Aturan masa sesi

1. Login dengan username dan password yang berhasil membuat **sesi aktif** dan status autentikasi harian untuk browser/perangkat yang sama.
2. Sesi aktif berakhir setelah **15 menit tanpa aktivitas pengguna**. Saat timeout, aplikasi melakukan logout sesi aktif dan mengarahkan pengguna ke layar masuk.
3. Jika status autentikasi harian masih berlaku, aplikasi dapat memulihkan/membuat sesi aktif baru secara otomatis tanpa meminta username dan password.
4. Status autentikasi harian berakhir pada pukul **23.59.59 waktu `Asia/Jakarta` pada tanggal login awal**. Setelah batas hari tersebut, pengguna wajib memasukkan username dan password lagi.
5. Aktivitas pengguna yang sah, seperti interaksi keyboard, klik/tindakan pointer, sentuhan, navigasi, atau tindakan form, memperbarui waktu idle sesi aktif. Aktivitas tersebut **tidak memperpanjang** status autentikasi harian melewati akhir hari.
6. Pergerakan mouse pasif, polling otomatis, sinkronisasi latar belakang, dan request heartbeat saja tidak dianggap aktivitas pengguna.
7. Jika status autentikasi harian kedaluwarsa, pemulihan tanpa kredensial dilarang meskipun browser masih terbuka. Pengguna harus login dengan username dan password.
8. Logout manual mengakhiri sesi aktif **dan menghapus status autentikasi harian**, sehingga akses berikutnya memerlukan username dan password.
9. Aturan diterapkan sama untuk role `super_admin` dan `petani`; role tidak mengubah durasi.

## 3. Perilaku antarmuka

- Saat sesi aktif berakhir karena idle, aplikasi mengarahkan pengguna ke layar masuk dan menampilkan pesan bahwa sesi berakhir karena tidak aktif. Jika status autentikasi harian masih berlaku, pulihkan sesi tanpa meminta kredensial; tampilkan form username/password bila pemulihan gagal atau batas harian sudah terlewati.
- Jika sesi idle akan segera berakhir, aplikasi boleh menampilkan peringatan singkat yang dapat diakses. Peringatan tidak memperpanjang batas status autentikasi harian.
- Aksi yang gagal karena sesi telah berakhir tidak boleh dilaporkan sebagai berhasil. Form yang belum tersimpan sebaiknya mempertahankan input lokal selama aman dan memungkinkan pengguna mengulang setelah login.
- Saat beberapa tab aplikasi terbuka, expiry sesi aktif harus diselaraskan; status autentikasi harian hanya dapat memulihkan sesi sampai akhir hari. Logout manual di satu tab mengakhiri status harian untuk semua tab.

## 4. Persyaratan keamanan dan implementasi

- Idle timeout sesi aktif harus ditegakkan server-side pada setiap request terlindungi; timer browser hanya membantu UX dan bukan kontrol keamanan tunggal.
- Status autentikasi harian harus memakai mekanisme pemulihan yang server-verifiable, terbatas ke browser/perangkat yang sama, tidak dapat dipakai setelah akhir hari, serta dapat dicabut lewat logout manual atau penonaktifan akun.
- Waktu kedaluwarsa harian dihitung berdasarkan zona waktu `Asia/Jakarta`. Aktivitas, refresh halaman, request API, atau pemulihan sesi tidak memperpanjangnya.
- Setelah idle, sesi aktif ditolak; pemulihan tanpa kredensial hanya diizinkan jika status autentikasi harian masih valid. Setelah status harian berakhir atau dicabut, akses terlindungi memerlukan login ulang dengan kredensial.
- Jangan menaruh token, password, atau credential sesi di URL, log, maupun pesan error.
- Implementasi harus mempertimbangkan web session/cookie dan API bearer token yang mungkin dipakai klien web. Jangan menyimpan credential pemulihan harian di `localStorage` atau `sessionStorage`; pilih mekanisme aman sesuai arsitektur aktual, misalnya cookie `HttpOnly`, `Secure`, dan `SameSite` atau credential server-side yang terlindungi. Strategi expiry/revocation harus konsisten di server dan klien, serta tidak boleh mengubah sesi aplikasi mobile.

## 5. Kriteria penerimaan

- Login username/password yang berhasil membuat sesi aktif dan status autentikasi harian.
- Pengguna yang idle selama 15 menit kehilangan sesi aktif dan melihat alur masuk kembali.
- Sebelum akhir hari, sesi aktif dapat dipulihkan tanpa username/password jika status autentikasi harian valid.
- Request otomatis di latar belakang tidak memperpanjang timeout idle.
- Setelah pukul 23.59.59 `Asia/Jakarta`, pengguna wajib login dengan username/password walaupun browser masih terbuka atau aktif.
- Aktivitas, refresh, dan pemulihan sesi tidak memperpanjang status autentikasi harian.
- Logout manual mengakhiri sesi dan mencabut status harian pada seluruh tab.
- Respons API terlindungi tanpa sesi aktif tidak mengembalikan data terlindungi; pemulihan otomatis hanya boleh membuat sesi baru jika status harian masih valid.
- Perilaku berlaku identik pada akun `super_admin` dan `petani`.
- Pemulihan dan login ulang menerapkan ulang status aktif akun, role, permission, serta cakupan data; akun dinonaktifkan tidak dapat dipulihkan.

## 6. Batasan dan sinkronisasi

- Spesifikasi kontrak API dasar mencatat token Sanctum 30 hari untuk klien non-web/mobile; untuk klien web (`device_name: 'durian-farm-web'` atau `client_type: 'web'`), runtime memisahkan **token sesi aktif web** (sliding idle 15 menit yang dibatasi sampai pukul 23.59.59 `Asia/Jakarta`) dan **token pemulihan harian** (`web:daily-recovery`) yang disimpan secara server-verifiable pada `personal_access_tokens` dan dikirim hanya melalui cookie `HttpOnly` (`durian_web_daily_auth`, `Path=/api/v1/auth`).
- Tidak diperlukan migrasi database baru: kedua token memakai tabel `personal_access_tokens` dengan pengikatan `family:<uuid>` dan `daily_exp:<unix_ts>` pada `abilities`; token pemulihan harian ditolak (`401 invalid_session_token`) jika dipakai sebagai Bearer API langsung.
- Endpoint tambahan non-breaking: `POST /api/v1/auth/web-session/recover`, `POST /api/v1/auth/web-session/logout`, `POST /api/v1/auth/web-session/touch`, dan `POST /api/v1/auth/web-session/expire-active`; header request latar belakang `X-Background-Request: 1` tidak memperpanjang timeout idle.
- Aplikasi mobile/offline-first tidak termasuk cakupan dokumen ini. Token non-web/mobile tetap menggunakan TTL Sanctum 30 hari serta kontrak sync mobile tanpa perubahan.

