# Spesifikasi Sesi Panen dan Revenue

- **Status:** DRAFT — rancangan untuk ditinjau; belum menjadi kontrak implementasi final
- **Tanggal audit kode:** 11 Desember 2026
- **Pembaruan UX:** 14 Desember 2026 — navigasi tab Panen tidak boleh terduplikasi
- **Pembaruan UX:** 14 Desember 2026 — kebutuhan daftar Penjualan & Revenue lintas kebun pada ruang kerja Panen
- **Cakupan:** alur sesi panen pada konteks kebun, penjualan aktual, dan pengalaman Penjualan & Revenue pada ruang kerja Panen global
- **Batas dokumen:** spesifikasi ini tidak mengubah atau menyatakan kode aplikasi/database telah diimplementasikan

## 1. Tujuan

Menyederhanakan pembuatan sesi panen untuk Admin dan Petani, terutama saat pengguna sudah berada pada halaman satu kebun. Relasi musim–sesi–hasil panen tetap dipertahankan di database. Dokumen ini juga mengusulkan sumber revenue yang berasal dari penjualan aktual sehingga angka pada Dashboard Petani tidak dihitung dari hasil panen yang belum terjual.

## 2. Acuan dan Kondisi Implementasi yang Diaudit

Dokumen ini melengkapi kebutuhan panen pada [`PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md), kebutuhan dashboard pada [`PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md`](../business/PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md), kontrak API pada [`API_CONTRACTS_V1.md`](../api/API_CONTRACTS_V1.md) dan `durian-farm-api/docs/API_SPECIFICATION.md`, serta rancangan tabel pada `durian-farm-api/docs/DATABASE.md`.

Temuan kode yang relevan:

- `harvest_seasons.status` tersimpan sebagai enum `planned`, `active`, atau `completed`. Field **Musim Panen** pada modal sesi adalah pilihan baris musim dari database, bukan nilai enum status.
- Sesi saat ini menyimpan `season_id`, `garden_id`, tanggal, nama opsional, dan catatan. API memvalidasi agar musim dan sesi berada dalam kebun yang sama.
- Pada dashboard kebun Petani, musim aktif yang tersedia ditampilkan sebagai dropdown; bila belum ada musim, UI mencoba membuat musim baru sebelum menyimpan sesi.
- Pada halaman Panen Admin, modal sesi meminta pilihan musim dari daftar. Bila belum tersedia musim, pengguna harus pergi ke halaman Musim Panen dahulu.
- Hasil panen menyimpan `session_id`, `garden_id`, dan `tree_id`. API mengambil kebun dari sesi dan menolak pohon yang berada di kebun berbeda. Database juga memiliki composite foreign key untuk menjaga relasi tersebut.
- Implementasi web menyediakan pencatatan dan daftar transaksi penjualan pada konteks Dashboard Kebun Petani. Backend menyediakan API daftar dan pencatatan transaksi, konfirmasi, serta pembatalan dengan permission penjualan. Rincian daftar agregat lintas kebun pada ruang kerja `/harvest` adalah kebutuhan UI baru dalam dokumen ini.
- Revenue bruto pada UI diturunkan dari ringkasan transaksi terkonfirmasi; verifikasi nilai dan cakupan tetap harus menggunakan respons API runtime, bukan estimasi dari berat panen.

Temuan ini menggambarkan source code yang diaudit, bukan jaminan bahwa server lokal atau database pengguna sedang menjalankan versi yang sama.

## 3. Target UX Pembuatan Sesi

### 3.1 Saat pengguna berada pada halaman satu kebun

Kebun berasal dari konteks halaman. Form **Buat Sesi Panen** menampilkan:

1. **Tanggal Panen** — wajib.
2. **Nama Sesi** — opsional.
3. **Catatan** — opsional.

Field pilihan musim tidak ditampilkan pada kondisi normal. Sistem menentukan `season_id` berdasarkan musim pada kebun tersebut:

- **Tepat satu musim berstatus `active`:** gunakan musim itu otomatis.
- **Tidak ada musim `active`:** buat musim aktif standar dan sesi secara atomik. Nama standar yang disarankan adalah `Musim Panen {tahun tanggal panen}`; tanggal mulai memakai tanggal sesi.
- **Lebih dari satu musim `active`:** tampilkan pilihan musim dengan nama dan rentang tahun/tanggal agar pengguna dapat memilih dengan jelas.

Sesi tidak boleh diam-diam dikaitkan ke musim `completed`. Musim `planned` juga tidak dipilih otomatis. Untuk pencatatan historis pada musim nonaktif, pengguna harus memilih musim secara eksplisit melalui alur yang mendukung pencatatan historis.

### 3.2 Saat Admin berada pada halaman Panen global

Karena tidak ada satu kebun yang menjadi konteks, Admin memilih kebun terlebih dahulu. Setelah kebun dipilih, aturan musim pada §3.1 berlaku. Daftar musim harus difilter berdasarkan kebun yang dipilih; sesi tidak boleh memakai musim milik kebun lain.

### 3.3 Prinsip interaksi

- Satu klik **Buat Sesi** menyimpan sesi dan setiap musim otomatis yang diperlukan sebagai satu proses yang aman. Jika salah satu langkah gagal, jangan tinggalkan musim otomatis yatim tanpa sesi.
- Beri pesan keberhasilan yang menyebut tanggal dan kebun; bila musim otomatis dibuat, beritahu nama musimnya secara singkat.
- Nama sesi bukan pengganti tanggal, musim, atau kebun. Pengguna boleh mengosongkannya.
- Status enum musim tetap dikelola dalam fitur Musim Panen dan tidak perlu menjadi pilihan pada form sesi sehari-hari.
- Pilihan musim eksplisit tetap dapat disediakan untuk Admin/pengelola pada mode pencatatan historis, bukan dipaksakan kepada Petani pada alur normal.
- Ruang kerja Panen gabungan memiliki satu baris tab untuk **Sesi & Hasil Panen**, **Laporan & Ekspor**, dan **Musim Panen**. Jangan merender kumpulan tab yang sama lagi di dalam konten section aktif.
- Screenshot rujukan 14 Desember 2026 memperlihatkan tab Panen muncul dua kali pada satu layar. Saat perbaikan UI, pertahankan satu lokasi navigasi yang konsisten; pastikan tab aktif, judul section, isi, dan route tetap sinkron. Perbaikan duplikasi ini tidak mengubah fungsi masing-masing tab atau kontrak API.

### 3.4 Penjualan & Revenue pada ruang kerja Panen global

Ruang kerja `/harvest` menyediakan satu tab **Penjualan & Revenue** untuk menelusuri transaksi pada seluruh kebun yang boleh diakses pengguna. Tab ini melengkapi tampilan penjualan yang sudah tersedia di Dashboard Kebun; kedua konteks membaca dan mengubah sumber transaksi yang sama.

- Letakkan tab pada baris navigasi Panen yang sama dengan **Sesi & Hasil Panen**, **Laporan & Ekspor**, dan **Musim Panen**. Render navigasi hanya sekali dan sinkronkan tab aktif, judul, route, serta konten.
- Tampilkan ringkasan jumlah transaksi terkonfirmasi dan **Revenue bruto** untuk cakupan filter aktif. Hanya status `confirmed` berkontribusi ke Revenue bruto; `draft` dan `void` tidak dihitung. Jika nilai agregat tidak tersedia, tampilkan **Belum tersedia**, bukan Rp0.
- Tampilkan daftar transaksi dengan tanggal penjualan, nama kebun, pembeli atau referensi, rincian item (pohon/grade bila tersedia, kuantitas dan satuan), nilai bruto, serta status transaksi.
- Sediakan filter yang dapat dibuka sesuai kebutuhan: kebun, rentang tanggal penjualan, dan status. Tampilkan ringkasan filter aktif dan aksi untuk menghapus filter.
- Pengguna dengan `sales.record` dapat memilih **Catat penjualan**. Form memilih kebun terlebih dahulu, kemudian hanya hasil panen yang tersedia pada kebun itu; setelah itu pengguna mengisi kuantitas, satuan (`kg` atau `buah`), harga satuan Rupiah, dan informasi transaksi yang didukung API. Gunakan aturan, validasi sisa kuantitas, dan proses konfirmasi yang sama dengan konteks Dashboard Kebun.
- Setelah transaksi dibuat, dikonfirmasi, atau dibatalkan, muat ulang daftar dan ringkasan agar perubahan tampil konsisten pada ruang kerja global dan Dashboard Kebun terkait.
- Aksi konfirmasi mengikuti permission yang diwajibkan API (`sales.record`); aksi pembatalan hanya untuk `sales.manage`. Jangan tampilkan atau mengandalkan kontrol UI sebagai pengganti otorisasi server.
- Backend tetap menjadi sumber kebenaran untuk daftar, status, agregat, dan scoping. Jangan mengambil transaksi semua kebun lalu menyaringnya hanya di browser. Perubahan ini adalah perluasan UI atas API penjualan yang sudah tersedia; tidak mengusulkan endpoint atau tabel baru.
- Halaman harus memiliki state memuat, kosong (termasuk belum ada transaksi), gagal memuat dengan aksi coba lagi, dan responsif untuk layar kecil. Tabel boleh beralih ke tampilan yang dapat digulir atau susunan ringkas tanpa menyembunyikan kebun, nilai, dan status.
- Jika filter kebun sudah dipilih ketika berpindah dari bagian lain dalam ruang kerja Panen, pertahankan filter itu bila masih relevan; saat memulai pencatatan dari konteks global, jangan mengasumsikan satu kebun terpilih jika daftar memuat lebih dari satu.

## 4. Kontrak dan Validasi Sesi yang Dituju

Endpoint pembuatan sesi perlu mendukung resolusi musim di server agar perilaku Admin dan Petani konsisten, tanpa mempercayai ID kebun atau musim yang tidak berada dalam cakupan pengguna.

Payload konseptual untuk konteks kebun:

```json
{
  "garden_id": "<id kebun>",
  "harvest_date": "YYYY-MM-DD",
  "session_name": "Panen pagi",
  "notes": "Catatan opsional"
}
```

`season_id` boleh diterima untuk kompatibilitas client lama atau pilihan eksplisit. Jika tidak dikirim, backend menyelesaikan musim sesuai §3.1 dalam transaksi. Backend wajib:

- memeriksa izin pencatatan dan akses akun terhadap kebun;
- memeriksa bahwa musim pilihan milik kebun yang sama dan dapat digunakan untuk tanggal tersebut;
- menyelesaikan pencarian/pembuatan musim otomatis dan pembuatan sesi secara atomik;
- mencegah musim otomatis ganda ketika dua request bersamaan, misalnya dengan mengunci baris kebun selama resolusi dan pembuatan;
- mengembalikan sesi beserta nama musim dan kebunnya agar UI dapat memberi konfirmasi yang bermakna.

Role dengan `harvest.record` dapat membuat sesi pada kebun yang memang dapat diaksesnya. Hak membuat sesi tidak otomatis memberi hak mengubah atau menghapus musim/sesi. Pengelolaan status dan penghapusan tetap mengikuti izin kelola yang terpisah.

## 5. Lokasi Hasil Panen per Pohon

Hasil panen tetap dicatat per pohon. Setiap record harus mempertahankan relasi:

`Hasil Panen → Sesi → Musim → Kebun`

dan relasi langsung:

`Hasil Panen → Pohon → Kebun`

Aturan wajib: `harvest_record.garden_id` harus sama dengan `harvest_session.garden_id` dan `tree.garden_id`. Nilai kebun berasal dari sesi di backend; client tidak boleh dapat memindahkan pohon ke kebun lain dengan mengirim ID yang tidak cocok.

UI menampilkan kebun secara eksplisit pada daftar hasil panen global Admin. Di Dashboard Kebun Petani, nama kebun harus jelas pada judul/konteks dan dapat ditampilkan pada baris hasil panen. Pemilihan pohon dalam form dibatasi ke pohon di kebun sesi terpilih. ID internal tidak ditampilkan sebagai pengganti nama pohon/kebun.

## 6. Rancangan Revenue Berbasis Penjualan Aktual

### 6.1 Definisi

Revenue adalah **nilai bruto penjualan yang sudah dikonfirmasi**, bukan nilai perkiraan hasil panen dan bukan laba bersih. Panen yang belum terjual tidak dihitung sebagai revenue. Harga referensi atau estimasi, jika kelak dibutuhkan, harus diberi label dan metrik terpisah.

Dashboard Petani yang belum memiliki sumber transaksi nyata tetap menampilkan **Belum tersedia**, bukan Rp0 dan bukan hasil perkiraan. Setelah sumber transaksi tersedia, total revenue ditampilkan dalam Rupiah dan dibatasi ke kebun serta akun yang berwenang.

### 6.2 Model data penjualan yang digunakan

Implementasi menggunakan transaksi `harvest_sales` dan item `harvest_sale_items`:

- **Transaksi penjualan (`harvest_sales`)**: ID, kebun, tanggal penjualan, status transaksi, referensi/catatan opsional, pencatat, timestamp, dan metadata audit.
- **Baris penjualan (`harvest_sale_items`)**: ID transaksi, hasil panen/pohon asal, opsional rincian grade, kuantitas terjual, satuan harga (`kg` atau `buah`), harga satuan Rupiah, dan total baris.

Relasi baris ke `harvest_record` memungkinkan penelusuran dari uang ke pohon, sesi, musim, dan kebun. Satu hasil panen boleh terjual dalam beberapa transaksi parsial; akumulasi penjualan tidak boleh melebihi kuantitas panen yang tersedia. Jika penjualan dibedakan menurut grade, baris penjualan perlu mengacu ke `harvest_detail` dan tidak boleh melebihi kuantitas grade terkait.

Rumus nilai baris:

`total_baris_idr = kuantitas_terjual × harga_satuan_idr`

Kilogram dan buah diperlakukan sebagai satuan terpisah; jangan mengonversi salah satunya. Nilai transaksi dan agregat disimpan/dihitung memakai tipe desimal yang sesuai, bukan floating point untuk nilai uang.

### 6.3 Validasi dan laporan

- Kuantitas terjual wajib positif dan sesuai satuan harga.
- Harga satuan Rupiah tidak boleh negatif.
- Pencatatan parsial memperhitungkan semua transaksi yang sudah dikonfirmasi untuk hasil panen/grade terkait.
- Validasi sisa kuantitas harus aman terhadap request bersamaan, misalnya dengan transaksi dan row lock.
- Hanya transaksi yang berstatus **terkonfirmasi/posted** masuk ke revenue dashboard dan laporan. Draft atau void tidak dihitung.
- Agregat revenue dapat difilter menurut rentang tanggal penjualan, kebun, musim, sesi, pohon, dan varietas jika relasinya tersedia.
- Semua endpoint melakukan pemeriksaan `garden_id` dan cakupan akun di server; filter client tidak menjadi kontrol akses.
- Laporan menyebut **Revenue bruto**. Biaya, komisi, piutang, pembayaran parsial, pajak, retur, dan laba bersih tidak masuk cakupan awal.

## 7. API, Sinkronisasi, dan Batas Perubahan UI

- API sesi perlu mendukung penyelesaian `season_id` otomatis dan tetap kompatibel dengan client yang mengirim `season_id` secara eksplisit.
- API penjualan yang tersedia menyediakan daftar, pencatatan, konfirmasi, dan pembatalan transaksi. UI global memakai kontrak tersebut dan ringkasan yang dikembalikan server; perubahan ini tidak menambah kontrak API.
- Operasi penjualan harus idempoten agar retry mobile tidak membuat transaksi ganda. ID client stabil atau idempotency key perlu ditetapkan sebelum fitur offline diaktifkan.
- Jika pencatatan penjualan tersedia offline, schema SQLite, antrean sinkronisasi, konflik kuantitas, dan aturan server untuk sisa stok hasil panen harus dirancang bersama. Jangan mengklaim revenue sinkron/offline sampai kontraknya tersedia.
- API laporan panen saat ini hanya mengagregasi kuantitas/berat panen; revenue harus berasal dari transaksi penjualan, bukan ditambahkan sebagai hasil kali berat panen dan harga asumsi.

## 8. Keputusan yang Ditetapkan & Diterapkan

1. **Nama musim otomatis:** `Musim Panen {tahun}` (`start_date = harvest_date`, `status = 'active'`), dibuat atomik bersama sesi dengan row lock pada `gardens`.
2. **Lebih dari satu musim aktif:** Dropdown pilihan musim aktif (nama + rentang tanggal) ditampilkan bagi semua role pembuat sesi di kebun tersebut.
3. **Pencatatan historis (`planned`/`completed`):** Tidak dipilih otomatis; Admin/pengelola berizin `harvest.manage` dapat memilih musim nonaktif secara eksplisit melalui mode historis.
4. **Granularitas penjualan:** Per transaksi (`harvest_sales`) dengan baris item per hasil panen (`harvest_record_id`, opsional `harvest_detail_id` untuk grade), satuan `kg` atau `buah` terpisah tanpa konversi.
5. **Scope akuntansi:** Hanya **Revenue bruto** dari transaksi berstatus `confirmed`. Pembayaran/piutang, diskon, retur, pajak, dan laba bersih di luar cakupan.
6. **Permission terpisah (least privilege):** `sales.view`, `sales.record`, dan `sales.manage` diberikan ke `super_admin`, `admin`, dan `petani` (tidak diberikan ke `tenaga_kerja` atau `pemerintah_desa`).
7. **Sinkronisasi offline mobile:** Penjualan bersifat **online-only** pada rilis ini; belum masuk `SyncEngineService` maupun skema SQLite mobile karena memerlukan kontrak idempotensi dan resolusi konflik stok parsial.
8. **Ruang kerja global:** `/harvest` memiliki bagian **Penjualan & Revenue** lintas kebun sesuai scope server. Tampilan per kebun tetap tersedia. Daftar dan ringkasan global serta per kebun menggunakan transaksi dan definisi Revenue bruto yang sama.

## 9. Batas Implementasi

Implementasi web dan API untuk resolusi musim otomatis serta `harvest_sales`/`harvest_sale_items` telah diterapkan dan diverifikasi pada backend/web. Sinkronisasi offline mobile untuk penjualan tetap ditangguhkan sampai kontrak idempotensi dan resolusi konflik stok disepakati.
