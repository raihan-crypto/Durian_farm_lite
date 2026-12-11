# Design Spec — Katalog Wilayah Nasional dan Aktivasi Desa/Blok

- **Status**: `DRAFT` — rancangan target, belum diterapkan pada kode atau database
- **Versi**: 1.0
- **Tanggal**: 2026-12-10
- **Cakupan**: Referensi wilayah nasional untuk pemilihan Petani dan daftar operasional Desa/Blok untuk Admin
- **Dokumen terkait**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md), [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md), [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md), [`PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md`](../business/PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md)

## 1. Tujuan

Durian Farm menyiapkan data referensi administratif seluruh Indonesia agar Petani dapat memilih wilayahnya tanpa meminta Admin membuat Desa satu per satu. Dashboard Admin hanya menonjolkan Desa dan Blok yang sudah digunakan oleh kebun, bukan seluruh katalog dan seluruh Blok kosong.

## 2. Katalog Referensi Nasional

- Katalog memuat hierarki **Provinsi → Kabupaten/Kota → Kecamatan → Desa**.
- Pada antarmuka, tiap tingkat dipilih melalui dropdown/combobox bertingkat. Ini adalah pilihan dari data database, bukan tipe SQL `ENUM` yang nilainya ditanam di kode.
- Pilihan diambil sesuai parent yang dipilih dan dapat dicari. Jangan memuat seluruh katalog nasional ke browser sekaligus.
- Data wilayah memiliki sumber resmi, versi/tanggal efektif, kode referensi, dan proses pembaruan yang dapat ditelusuri. Sumber nasional final masih mengikuti keputusan pada `ID_AND_TERRITORY_CODE_SPEC.md` (`OD-02`).
- Kode referensi resmi dipakai untuk rekonsiliasi dan membedakan nama yang sama. ID hash internal tetap terpisah dari kode referensi/tampilan sesuai keputusan ID target.
- Dalam alur Petani, setelah Provinsi, Kabupaten/Kota, dan Kecamatan dipilih, opsi Desa menampilkan nama Desa saja dan pencarian hanya mencocokkan nama. Nilai relasi yang dikirim tetap ID stabil; kode referensi tidak ditampilkan atau dipakai untuk pencarian Petani.
- Pembaruan katalog harus upsert secara idempoten berdasarkan identitas referensi resmi, menjaga ID internal dan relasi yang sudah digunakan, serta menandai perubahan/penghapusan wilayah tanpa memutus histori kebun.

## 3. Desa dan Blok Operasional

### 3.1 Aktivasi Desa

Desa dari katalog nasional dapat dipilih meskipun belum pernah dipakai. Desa ditampilkan pada daftar utama Dashboard Admin setelah memiliki sekurang-kurangnya satu Blok yang digunakan oleh kebun. Status tampil dapat diturunkan dari relasi operasional dan jumlah kebun, tidak harus berarti seluruh katalog referensi berstatus aktif.

### 3.2 Minimum 30 Blok

- Setiap Desa yang mulai digunakan untuk pendaftaran kebun harus menyediakan sedikitnya **30 Blok awal**, dengan nama `Blok 01` sampai `Blok 30`.
- Blok awal dibuat **secara lazy dan idempoten ketika Desa pertama kali dipakai** dalam alur pelengkapan kebun. Jangan membuat 30 Blok untuk semua Desa ketika mengimpor katalog nasional.
- Pengulangan atau permintaan bersamaan tidak boleh membuat nama/urutan duplikat. Pembuatan harus memeriksa data yang telah ada dalam transaksi terkendali.
- Bila kebutuhan lapangan melebihi 30, Blok tambahan dapat ditambahkan melalui alur pengelolaan yang berizin, tanpa kode tampilan Blok.
- Blok awal yang masih kosong berstatus tersedia untuk dipilih, tetapi belum ditampilkan pada daftar utama Blok aktif Admin. Blok menjadi **aktif/terpakai** setelah memiliki sekurang-kurangnya satu kebun yang tidak dihapus.

### 3.3 Daftar Dashboard Admin

- Daftar utama Desa hanya menampilkan Desa yang memiliki Blok aktif/terpakai melalui kebun yang masih aktif.
- Daftar utama Blok hanya menampilkan Blok yang memiliki sekurang-kurangnya satu kebun yang tidak dihapus.
- Kedua daftar memakai pagination dan pencarian/filter sisi server. Jangan mengambil semua record sekaligus.
- Gunakan kontrol **Wilayah** bertingkat yang konsisten: daftar Desa menyediakan Provinsi → Kabupaten/Kota → Kecamatan; daftar Blok menyediakan Provinsi → Kabupaten/Kota → Kecamatan → Desa. Daftar operasional tetap hanya berisi record terpakai.
- Pada halaman Kebun, filter wilayah berakhir pada Desa → Blok; konteks administratif yang lebih tinggi dapat dipilih melalui parent wilayah. Rincian interaksi dan pencarian ada pada [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md).
- Halaman hanya menampilkan pencarian dan satu tombol **Filter**. Panel Filter menampung pilihan wilayah bertingkat dan Status bila relevan; jangan menampilkan semua dropdown langsung di halaman.
- Opsi parent dan child hanya berasal dari Desa/Blok/Kebun terpakai yang terlihat dalam scope Admin. Blok terpakai berarti mempunyai Kebun yang tidak dihapus; Desa terpakai berarti mempunyai Blok terpakai. Blok awal kosong tidak membuat wilayah tampil sebagai aktif.
- Perubahan parent mengosongkan filter anak. Opsi dicari/dimuat dari server sesuai parent dan data terpakai; jangan mengambil seluruh katalog nasional atau potongan record pertama dengan batas arbitrer. Kueri, filter, dan pagination tetap tunduk pada scope akses.
- Kebun yang belum mempunyai relasi wilayah valid tetap dapat dicari pada daftar tanpa filter wilayah, tetapi tidak menambah pilihan Provinsi/Desa/Blok.
- Pencarian entitas operasional memakai nama Desa, Blok, atau Kebun sesuai halaman. Kode Desa, Kode Induk, dan ID internal bukan kata kunci pada pemilih wilayah Petani.
- Dalam tabel utama Katalog Referensi Admin, tampilkan **Kode Referensi**, **Nama Wilayah**, **Tingkat**, dan **Wilayah Administratif** (jalur nama parent). Sembunyikan **Kode Induk** serta **Sumber / Versi** dari tabel utama; metadata tersebut tetap dipelihara internal untuk relasi, provenance, audit, dan impor.
- Katalog nasional tetap dapat dicari pada alur pemilihan Desa. Jika Admin perlu memeriksa atau mengelola wilayah yang belum digunakan, sediakan mode pencarian katalog yang terpisah dari daftar aktif, sesuai permission.
- Jika belum ada Desa/Blok terpakai, tampilkan empty state yang menjelaskan bahwa data akan muncul setelah kebun menggunakan wilayah tersebut.
- Penghapusan/arsip kebun, pemindahan kebun antar-Blok, dan penghapusan/arsip Blok harus memperbarui status terpakai secara konsisten tanpa menghilangkan histori.

## 4. Alur Pemakaian

```mermaid
flowchart TD
    A[Petani melengkapi data kebun] --> B[Pilih Provinsi]
    B --> C[Pilih Kabupaten/Kota]
    C --> D[Pilih Kecamatan]
    D --> E[Pilih Desa dari katalog nasional]
    E --> F[Sistem memastikan tersedia minimal 30 Blok]
    F --> G[Petani memilih Blok]
    G --> H[Kebun tersimpan dengan relasi Blok]
    H --> I[Blok tampil sebagai aktif/terpakai di Dashboard Admin]
    I --> J[Desa tampil sebagai aktif/terpakai di Dashboard Admin]
```

Nama Desa yang sama tidak cukup untuk mencocokkan wilayah; seluruh pilihan tetap terikat ke kode/identitas referensi dan parent administratif yang benar.

## 5. Kondisi Implementasi Saat Ini

Bagian ini adalah konteks untuk perencanaan migrasi, bukan klaim implementasi target:

- `VillageController::referenceCatalog()` saat ini menyediakan katalog statis untuk Kabupaten Banyumas.
- Endpoint daftar Desa dan Blok memakai pagination, tetapi default Desa belum dibatasi ke wilayah yang terpakai; endpoint Blok memiliki filter `village_id`.
- `Village::created` memanggil generator 30 Blok awal. Perintah `durian:backfill-village-blocks` memproses semua Desa yang ada.
- Model Desa/Blok memakai soft delete. Blok memiliki `approval_status`, tetapi daftar Admin saat ini tidak secara default membatasi hanya pada blok yang memiliki kebun.
- Halaman Blok web memuat opsi filter Desa dengan meminta paling banyak 100 record pertama, sehingga belum cocok untuk katalog nasional.

Saat mengembangkan katalog nasional, jangan menjalankan backfill 30 Blok terhadap seluruh katalog. Pemicu otomatis harus dibatasi ke Desa yang benar-benar mulai dipakai.

## 6. Dampak Teknis yang Perlu Dirancang

- Impor dan pemutakhiran dataset nasional, sumber data, versi, lisensi, serta proses koreksi wilayah.
- Model penyimpanan referensi administratif dan pemetaan ke entitas Desa operasional yang memakai ID hash.
- Query dropdown bertingkat/pencarian yang efisien serta pagination filter Dashboard Admin.
- Definisi kebun yang dihitung sebagai pemakaian aktif, termasuk status kebun, soft delete, pemindahan, dan histori.
- Transaksi/idempotensi pembangkitan Blok awal dan pemeliharaan command backfill agar tidak membuat jutaan Blok kosong.
- Sinkronisasi katalog dan pilihan wilayah di mobile/offline tanpa mengunduh seluruh data nasional secara default.

Dokumen ini tidak mengubah kode, skema database, dataset, atau endpoint yang berjalan.

### 6.1 Format Dataset & Instruksi Impor Nasional (`durian:import-territory-catalog`)

Karena dataset wilayah resmi seluruh Indonesia belum tersedia di repository (sumber, versi, lisensi, dan jadwal pembaruan masih menunggu keputusan `OD-02`), tabel `territory_references` saat ini hanya terisi baseline terverifikasi `BanyumasRegionData` (`33.02-banyumas-v1`).

**Format file JSON impor** (array objek):
```json
[
  { "level": "province", "code": "32", "parent_code": null, "name": "Jawa Barat" },
  { "level": "regency", "code": "32.02", "parent_code": "32", "name": "Kabupaten Sukabumi" },
  { "level": "district", "code": "32.02.01", "parent_code": "32.02", "name": "Cibadak" },
  { "level": "village", "code": "32.02.01.01", "parent_code": "32.02.01", "name": "Sukamaju" }
]
```

**Langkah deployment & impor**:
1. Jalankan migrasi: `php artisan migrate --force`
2. Validasi file dataset tanpa menulis ke DB: `php artisan durian:import-territory-catalog /path/to/wilayah.json --source="<sumber resmi>" --dataset-version="<versi>" --dry-run`
3. Impor idempoten ke `territory_references` (aman diulang tanpa menggandakan baris, mengganti UUID, atau membuat Blok kosong): `php artisan durian:import-territory-catalog /path/to/wilayah.json --source="<sumber resmi>" --dataset-version="<versi>" --effective-date=YYYY-MM-DD --deactivate-version=33.02-banyumas-v1`

## 7. Kriteria Penerimaan Target

- [ ] Katalog referensi tersedia untuk seluruh hierarki administratif Indonesia dari sumber yang disepakati.
- [ ] Petani memilih wilayah melalui pilihan bertingkat yang mengambil data sesuai parent, bukan SQL `ENUM` atau payload seluruh Indonesia.
- [ ] Pemilihan Desa yang belum pernah dipakai tetap dapat dilakukan dari katalog nasional.
- [ ] Desa yang mulai digunakan menyediakan sedikitnya 30 Blok awal secara lazy dan idempoten.
- [ ] Import katalog nasional tidak membuat 30 Blok untuk setiap Desa.
- [ ] Blok hanya tampil aktif/terpakai di Dashboard Admin setelah memiliki kebun yang tidak dihapus.
- [ ] Desa hanya tampil aktif/terpakai di Dashboard Admin jika memiliki Blok yang digunakan oleh kebun.
- [ ] Daftar Admin dipaginasi dan memiliki pencarian/filter server-side; data tidak dimuat seluruhnya ke browser.
- [ ] Filter Desa, Blok, dan Kebun memakai pola wilayah bertingkat dengan tingkat akhir yang sesuai untuk tiap halaman; opsi anak mengikuti parent dan dimuat sesuai kebutuhan.
- [ ] Wilayah filter hanya memuat parent yang mempunyai data operasional terpakai dalam scope Admin; Blok kosong tidak mengaktifkan wilayah.
- [ ] Kontrol filter disembunyikan dalam satu panel sampai tombol **Filter** dibuka; pencarian tetap terlihat.
- [ ] Pemilih Desa Petani memperlihatkan nama saja dan tidak mencari kode; identitas hasil tetap memakai relasi ID katalog yang tepat.
- [ ] Tabel referensi Admin menampilkan satu Kode Referensi dan nama jalur parent sebagai Wilayah Administratif; Kode Induk dan Sumber/Versi tidak tampil di tabel utama, tetapi metadata internal tetap terjaga.
- [ ] Relasi Desa–Blok–Kebun tetap berbasis ID dan pembaruan katalog tidak memutus histori.
