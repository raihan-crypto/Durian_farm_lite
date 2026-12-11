# Design Spec — Alur Pembuatan Kebun Petani Tanpa Draft

- **Status**: `DRAFT` — target produk, belum diterapkan pada kode aplikasi, database, atau API
- **Versi**: 1.0
- **Tanggal**: 2026-12-09
- **Ruang lingkup**: Pembuatan kebun Petani dan pelengkapan data lokasi melalui fitur yang sudah ada
- **Dokumen terkait**: [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md), [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md)

## 1. Keputusan Produk

Petani membuat kebun dengan mengisi **Nama Kebun** saja. Setelah menekan **Buat kebun**, record kebun langsung tersimpan sebagai kebun milik Petani. Pembuatan ini tidak meminta nama Desa, tidak membuat record Desa/Blok, dan tidak memberi status siklus hidup `draft`.

Data administratif dan pengelompokan kebun dilengkapi sesudah pembuatan lewat fitur **Lengkapi data** yang sudah tersedia pada dashboard/detail kebun Petani. Data tersebut mencakup Provinsi, Kabupaten/Kota, Kecamatan, Desa, Blok, serta luas kebun. Patokan/deskripsi tetap opsional bila aturan PRD terkait mempertahankannya.

Kondisi bahwa data lokasi belum lengkap ditampilkan sebagai **status kelengkapan data**, bukan status Draft. Dengan begitu, kebun telah tercatat dan muncul pada daftar Petani, sementara UI tetap memberi petunjuk jelas untuk melengkapi informasinya.

## 2. Alur Pengguna

```mermaid
flowchart TD
    A[Dashboard Petani] --> B[Daftarkan kebun]
    B --> C[Isi Nama Kebun]
    C --> D[Buat kebun]
    D --> E[Kebun tercatat dan terhubung ke Petani]
    E --> F[Dashboard menampilkan Perlu dilengkapi]
    F --> G[Gunakan Lengkapi data yang sudah ada]
    G --> H[Pilih Provinsi, Kabupaten/Kota, Kecamatan, dan Desa]
    H --> I[Pilih Blok dan lengkapi luas kebun]
    I --> J[Simpan data kebun]
```

### 2.1 Pembuatan

- Form awal hanya meminta **Nama Kebun**.
- Setelah berhasil, tampilkan notifikasi singkat (toast): **Kebun berhasil dibuat. Lengkapi lokasi, blok, dan luas kebun melalui Lengkapi data.**
- Tutup form dan tetap tampilkan dashboard/daftar kebun; jangan membuka layar sukses atau meminta Petani memilih **Nanti saja** / **Lengkapi data** sebelum kembali ke dashboard.
- Kartu kebun segera terlihat di dashboard/daftar kebun dan menunjukkan **Lokasi belum lengkap** atau **Perlu dilengkapi** sampai data wajib lokasi tersimpan.
- Kartu kebun menyediakan akses **Lengkapi data**, sehingga Petani dapat meneruskan sekarang atau kembali melengkapinya nanti.
- Jangan menyimpan nama Desa sementara; jangan membuat Desa/Blok otomatis dari input nama kebun.
- Kebun dibuat dalam scope Petani pembuatnya dengan relasi kepemilikan yang sesuai aturan produk.

### 2.2 Pelengkapan

- Gunakan kembali pengingat **Perlu dilengkapi** dan form/modal **Lengkapi data** yang tersedia. Jangan menambahkan alur pelengkapan lokasi kedua.
- Petani memilih urutan administratif Provinsi → Kabupaten/Kota → Kecamatan → Desa, lalu Blok yang berada di bawah Desa terpilih.
- Pilihan Desa harus menampilkan konteks administratif lengkap. Nama Desa yang sama di wilayah berbeda tidak boleh otomatis disamakan.
- Petani melengkapi luas kebun sesuai satuan kanonik PRD. Field opsional tidak boleh menghalangi penyimpanan data wajib.
- Setelah penyimpanan berhasil, indikator kelengkapan diperbarui dan konteks Desa/Blok tampil pada kartu/detail kebun.

## 3. Model Status yang Disarankan

Pisahkan **keberadaan kebun** dari **kelengkapan datanya**:

- Keberadaan: kebun berhasil dibuat dan muncul pada daftar Petani.
- Kelengkapan lokasi: `belum_lengkap` sampai relasi administratif/Blok dan data wajib lain sudah tersedia; kemudian `lengkap`.

Status tampilan yang disarankan adalah **Lokasi belum lengkap** dan **Data lengkap**. Hindari label **Draft** untuk hasil pembuatan kebun. Nama teknis field/enum dan apakah status kelengkapan disimpan atau dihitung belum ditetapkan.

## 4. Batas Keputusan yang Belum Ditentukan

Pernyataan “langsung menjadi kebun” menetapkan bahwa record kebun langsung dibuat dan bukan Draft. Ini belum menetapkan izin memakai seluruh fungsi operasional sebelum lokasinya lengkap. Sebelum implementasi, pemilik produk perlu memutuskan:

1. Apakah Petani boleh menambahkan pohon, aktivitas, pengukuran, dan panen saat lokasi kebun belum lengkap.
2. Jika fungsi operasional dibatasi, pembatasan mana yang berlaku dan bagaimana kebun tetap mudah ditemukan untuk dilengkapi.
3. Field minimum selain Nama Kebun yang diperlukan database/runtime sebelum kebun tanpa `block_id` dapat disimpan.
4. Ketika Petani memilih Desa dalam **Lengkapi data**, sistem menyediakan minimal 30 Blok secara lazy/idempoten sesuai keputusan pada [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](./NATIONAL_TERRITORY_CATALOG_SPEC.md). Pembuatan awal kebun tanpa wilayah tetap tidak membuat Desa/Blok.

Jangan mengubah keputusan terbuka ini menjadi asumsi implementasi. Kondisi runtime saat ini tetap tercatat pada dokumen `VERIFIED` dan harus dibedakan dari target ini.

## 5. Dampak yang Perlu Diselaraskan Sebelum Implementasi

- **Database/relasi**: skema runtime saat ini mensyaratkan Blok pada sejumlah alur. Kebun yang dibuat sebelum pemilihan Desa/Blok memerlukan rancangan penyimpanan dan migrasi yang kompatibel.
- **API**: kontrak create perlu menerima nama Kebun saja untuk tahap awal; endpoint pelengkapan harus mempertahankan identitas kebun dan memvalidasi konsistensi Desa–Blok.
- **Dashboard**: daftar, pencarian, agregat, dan pengingat perlu tetap menampilkan kebun tanpa Desa/Blok.
- **Mobile/sinkronisasi**: cache dan antrean perlu mempertahankan kebun yang belum punya relasi wilayah, tanpa menghilangkannya dari daftar lokal.
- **Hak akses**: kebun langsung masuk ke scope kepemilikan Petani yang membuatnya; perubahan model kelengkapan tidak boleh memperluas akses.

Dokumen ini tidak mengubah kode aplikasi, database, API, atau kontrak sinkronisasi.

## 6. Kriteria Penerimaan Target

- [ ] Petani hanya perlu mengisi Nama Kebun untuk membuat kebun.
- [ ] Kebun segera tersimpan dan tampil pada daftar Petani tanpa status Draft.
- [ ] Form awal tidak meminta atau menyimpan teks nama Desa.
- [ ] Desa, Blok, dan data lokasi ditambahkan melalui fitur **Lengkapi data** yang sudah ada.
- [ ] Status kelengkapan terlihat jelas dan tidak disalahartikan sebagai status siklus hidup Draft.
- [ ] Nama Desa yang sama lintas wilayah tidak digabung tanpa konteks administratif lengkap.
- [ ] Kebun belum lengkap tetap berada pada scope pemiliknya dan tersinkron sesuai keputusan teknis yang disepakati.
- [ ] Kebijakan fungsi operasional sebelum data lengkap diputuskan sebelum implementasi.
