# Design Spec Teknis — Struktur ID Hash, Kode Desa, dan Alur Lokasi Kebun Ringan

- **Status**: `DRAFT` — rancangan teknis target produk; belum diterapkan pada kode aplikasi, database, maupun kontrak API berjalan
- **Versi**: 1.3
- **Tanggal**: 2026-12-11
- **Ruang lingkup**: Perubahan struktur ID internal dan kode tampilan untuk Desa, Blok, Kebun, dan Pohon; alur pembuatan kebun ringan bagi Petani beserta pelengkapan lokasi melalui fitur **Lengkapi data**; serta analisis dampak lintas relasi data, tampilan, API, database, QR publik, dan sinkronisasi mobile
- **PRD & aturan bisnis terkait (`DRAFT`)**:
  - [`PRD_SISTEM_DURIAN_FARM.md`](../business/PRD_SISTEM_DURIAN_FARM.md)
  - [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md)
  - [`PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md`](../business/PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md)
  - [`PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md`](../business/PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md)
  - [`BUSINESS_RULES_PRODUCT_DRAFT.md`](../business/BUSINESS_RULES_PRODUCT_DRAFT.md)
- **Design spec terkait (`DRAFT`)**:
  - [`DESIGN_SPEC.md`](./DESIGN_SPEC.md)
  - [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](./WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md)
  - [`TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC.md`](./TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC.md)
  - [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](./FARMER_GARDEN_CREATION_FLOW_SPEC.md)
  - [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](./NATIONAL_TERRITORY_CATALOG_SPEC.md)
  - [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md)
  - [`TREE_PRINTED_LABEL_SPEC.md`](./TREE_PRINTED_LABEL_SPEC.md)
- **Catatan kondisi runtime saat ini (`VERIFIED`)**:
  - [`BUSINESS_RULES.md`](../business/BUSINESS_RULES.md)
  - [`DATA_DICTIONARY.md`](../database/DATA_DICTIONARY.md)
  - [`API_CONTRACTS_V1.md`](../api/API_CONTRACTS_V1.md)
  - [`OFFLINE_SYNC_CONTRACT.md`](../api/OFFLINE_SYNC_CONTRACT.md)
  - [`MOBILE_SQLITE_SCHEMA.md`](../database/MOBILE_SQLITE_SCHEMA.md)

> [!IMPORTANT]
> **Pemisahan Target Produk dan Kondisi Runtime**: Dokumen ini mendefinisikan arsitektur target berstatus `DRAFT`. Implementasi yang sedang berjalan saat ini tetap memakai primary key `CHAR(36)` UUID dan generator kode bertingkat (`TerritoryCodeService` dan `TreeIdentityNumberService`). Alur web saat ini dapat menyimpan kebun Draft dengan nama Desa sementara dan `block_id` kosong; target terbaru mengganti alur itu menjadi kebun langsung tercatat dari Nama Kebun saja. Dokumen berstatus `VERIFIED` dipertahankan sebagai catatan kondisi runtime sampai perubahan produk diterapkan dan diverifikasi.

---

## 1. Pemisahan Kondisi Implementasi Saat Ini vs Rancangan Target

Tabel berikut memisahkan fakta implementasi yang sudah berjalan pada repository runtime (`durian-farm-api`, `durian-farm-web`, `durian-farm-mobile`) dari rancangan target pada spesifikasi ini:

| Aspek | Kondisi Implementasi Saat Ini (`VERIFIED` Runtime) | Rancangan Target (`DRAFT`) |
|---|---|---|
| **ID internal Desa, Blok, Kebun, Pohon** | `CHAR(36)` UUID (`HasUuids` / `Str::uuid()`) pada `villages.id`, `blocks.id`, `gardens.id`, dan `trees.id`, divalidasi dengan aturan `'uuid'` di API. | Hash acak unik yang *opaque* dan stabil seumur hidup record; tidak diturunkan dari nama, parent, kode desa, varietas, atau urutan. Format spesifik menunggu keputusan (`OD-01`). |
| **Kode Desa (`village_code`)** | `VARCHAR(10) NULL`; dibentuk oleh `TerritoryCodeService::villageCodeFor()` dari referensi lokal `BanyumasRegionData` (`[KodeKecamatan].[UrutDesa]`, mis. `06.05` atau fallback `00.xx`). | Satu-satunya kode tampilan wilayah pada sistem, mengacu kode desa nasional setelah sumber disepakati (`OD-02`). Berdiri sendiri pada entitas Desa, tidak diturunkan ke entitas anak, dan bernilai `NULL` saat lokasi desa belum terverifikasi. |
| **Kode Blok (`block_code`)** | `VARCHAR(10) NULL`; dibentuk sebagai `[KodeDesa].[UrutBlok]` (mis. `06.05.01`) untuk blok awal (`Blok 01`–`Blok 30`), serta di-*cascade* ulang jika `village_code` berubah. | **Ditiadakan sebagai kode tampilan.** Blok menjadi pengelompokan relasional di bawah Desa tanpa prefix kode Desa. Desa yang mulai digunakan memiliki minimal 30 Blok awal; pemicunya dijelaskan pada `OD-04`. |
| **Kode Kebun (`garden_code`)** | `VARCHAR(20) NULL`; nomor 3 digit manual (`001`–`999`) atau otomatis mulai `100` per blok (`TerritoryCodeService::gardenCodeFor()`), diminta pada modal buat kebun dan ditampilkan di UI. | **Ditiadakan sebagai kode tampilan dan input form.** Kebun merupakan pengelompokan/entitas terkait di bawah Blok/Desa yang dikenali lewat nama kebun, konteks wilayah, dan kepemilikan. |
| **Kode & NIK Pohon (`tree_code`, `tree_identity_number`)** | `trees.tree_code VARCHAR(100) NOT NULL` (`UNIQUE(garden_id, tree_code)`) dan `tree_identity_number VARCHAR(50) NULL` berformat lama yang dibuat oleh `TreeIdentityNumberService`. | Kode identifikasi tampilan ringkas: `[KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]`, contoh `D02-07-012-BW`. Bukan ID internal, foreign key, atau token QR. |
| **Pembuatan awal Kebun oleh Petani** | `AddGardenWizardModal` meminta nama Kebun dan nama Desa; `GardenRequest` menerima `draft_village_name`, dan `GardenController` menyimpan record Draft tanpa `block_id`. | Petani hanya memasukkan **Nama Kebun**. Record kebun langsung dibuat tanpa status Draft dan tanpa teks Desa sementara. Lokasi dilengkapi kemudian melalui fitur yang sudah ada; izin operasi sebelum lengkap masih perlu diputuskan. |
| **Katalog wilayah dan daftar Desa/Blok Admin** | `referenceCatalog()` saat ini statis untuk Banyumas; endpoint Desa/Blok sudah dipaginasi, tetapi Desa tidak difilter berdasarkan pemakaian dan halaman Blok memuat opsi Desa maksimal 100. Desa otomatis membuat 30 Blok dan command backfill memproses seluruh Desa. | Katalog referensi mencakup Indonesia dan dipilih secara bertingkat tanpa memuat semua data sekaligus. Desa yang mulai digunakan mendapat minimal 30 Blok secara lazy/idempoten. Dashboard Admin menampilkan Desa/Blok yang sudah dipakai kebun saja. Lihat [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](./NATIONAL_TERRITORY_CATALOG_SPEC.md). |
| **Fitur "Lengkapi data" di Dashboard Petani** | Seksi **Perlu dilengkapi** (`PetaniDashboardView`) memeriksa kekosongan `area_m2`/`area_hectares` dan `address`/`description`, lalu mengarahkan ke banner/modal **Lengkapi Data Kebun** (`PetaniGardenDashboard` & `GardenDetailPage`) yang saat ini hanya memuat dropdown `Desa`, `Blok`, `Nama Kebun`, `Luas (m²)`, dan `Patokan/Deskripsi`. | **Digunakan kembali dan diperluas tanpa alur duplikat**: pengingat **Perlu dilengkapi** dan modal **Lengkapi Data Kebun** menangani **Provinsi → Kabupaten/Kota → Kecamatan → Desa kanonik → Blok**, luas (`m²`), dan patokan/deskripsi. Kebun tercatat segera; pelengkapan memperbarui lokasi. |
| **Penanganan nama Desa yang sama** | `TerritoryDuplicateGuard` hanya memeriksa keunikan nama desa per `district` string lokal; belum ada alur input nama desa sementara lintas wilayah nasional. | Nama desa yang sama **tidak pernah otomatis digabung** (*no auto-merge*). Pencocokan ke master Desa memerlukan konfirmasi konteks administratif lengkap (`Provinsi`, `Kabupaten/Kota`, `Kecamatan`). |
| **QR Publik Pohon** | `tree_qr_codes` memakai `public_token` acak 40 karakter alfanumerik (`TreeQrCodeService`) dengan URL `/t/{token}`; `PublicTreePresenter` menyertakan opsi `tree_code` dan membaca lokasi via `garden.block.village`. | Tetap memakai `public_token` acak terpisah (bukan ID hash pohon). ID hash dilarang tampil di publik, `tree_code` dilepas dari tampilan publik target, dan lokasi publik aman terhadap kebun yang lokasinya belum lengkap. |

---

## 2. Rancangan Struktur ID Internal dan Kode Wilayah

### 2.1 ID Internal Berbentuk Hash Acak yang Unik dan Stabil

1. **Cakupan entitas**: `villages`, `blocks`, `gardens`, dan `trees` masing-masing menggunakan ID internal acak berbentuk hash sebagai primary key.
2. **Sifat wajib ID hash**:
   - **Unik**: dijamin unik pada tabelnya (dan direkomendasikan memiliki ruang entropi yang meminimalkan peluang benturan global).
   - **Opaque (tanpa makna domain)**: nilai ID murni hasil pembangkitan acak kriptografis (CSPRNG) atau fungsi hash atas sumber entropi acak. ID **tidak boleh** dibentuk dari atau menyematkan `village_code`, nama desa/blok/kebun/pohon, ID parent, kode varietas, nomor urut, maupun stempel waktu yang dapat diurutkan/ditebak pihak luar.
   - **Stabil (*immutable*)**: ID dibuat satu kali saat entitas pertama kali disimpan dan **tidak pernah berubah** sepanjang umur hidup record, termasuk ketika:
     - Nama desa, blok, kebun, atau pohon diubah;
     - Lokasi kebun dilengkapi dari status belum lengkap menjadi lengkap (memilih Desa kanonik dan Blok);
     - Kebun dipindahkan ke Blok/Desa lain atau pohon dipindahkan/dikoreksi varietasnya oleh peran berwenang;
     - Kode tampilan Desa (`village_code`) diperbarui.
3. **Peran dan batas visibilitas**:
   - ID hash menjadi kunci relasi internal pada database (`PK`/`FK`), parameter resource pada endpoint terautentikasi (`/api/v1`), kunci referensi pada cache SQLite serta delta/tombstone sinkronisasi mobile, dan penunjuk record pada `audit_logs`.
   - ID hash **bukan kode operasional pengguna**: tidak ditampilkan pada kartu, kolom tabel, label cetak, pengingat dashboard, maupun respons halaman/API QR publik. Kode identifikasi tampilan pohon terpisah dan boleh ditampilkan/dicetak secara internal.

### 2.2 Aturan Kode Wilayah dan Kode Identifikasi Pohon

1. **Kode wilayah**: Kode wilayah administratif disimpan pada Desa (`villages.village_code`). Kode ini menjadi komponen kode identifikasi pohon; bukan bagian dari ID internal Desa atau entitas turunannya.
2. **Tanpa kode pada entitas turunan**:
   - **Blok** hanya merupakan pengelompokan di bawah Desa dan ditampilkan dengan nama blok (misalnya `Blok 01` atau nama blok lokal) serta konteks Desa.
   - **Kebun** hanya merupakan entitas/pengelompokan di bawah Blok dan Desa, ditampilkan dengan nama kebun dan konteks wilayahnya.
   - **Pohon** memiliki kode identifikasi tampilan ringkas `[KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]` selain nama pohon (bila diisi), varietas, kebun asal, dan atribut tanam/status. Kode adalah label turunan yang diperbarui mengikuti varietas/lokasi.
3. **Isolasi kode Desa**:
   - `village_code` tidak disertakan dalam ID internal atau atribut Blok/Kebun. Kode pohon tampilan mengambil kode Desa dari relasi saat dirender atau diperbarui.
   - Perubahan kode Desa tidak mengubah ID internal. Kode identifikasi tampilan pohon terkait mengikuti kode Desa terbaru.
4. **Larangan kode rekaan**: Record Desa atau referensi lokasi yang belum terverifikasi terhadap wilayah administratif lengkap tidak boleh diberi `village_code` sementara/sekuensial buatan aplikasi; nilai kode dibiarkan `NULL` (ditampilkan sebagai *Kode desa belum tersedia* pada antarmuka admin bila relevan) sampai terhubung ke referensi kode desa nasional yang sah (`OD-02`).

### 2.3 Aturan Kode Identifikasi Pohon Ringkas

Kode identifikasi pohon target mengikuti format `[KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]`, contoh `D02-07-012-BW`.

Kode identifikasi ini adalah identitas tampilan internal pada aplikasi dan **berbeda dari kode singkat yang dicetak pada label fisik**. Label fisik mengikuti [`TREE_PRINTED_LABEL_SPEC.md`](./TREE_PRINTED_LABEL_SPEC.md), dengan pola `[AWALAN_KEBUN][NOMOR_URUT_POHON]` seperti `A001` atau `B023`. Awalan dapat diatur personal per kebun dan boleh sama di kebun lain; kode label bukan kunci unik global, sedangkan identitas pohon tetap memakai ID internal dan token QR.

1. **Komponen kode**:
   - `KODE_DESA`: kode wilayah Desa yang terverifikasi.
   - `NO_KEBUN_DI_DESA`: nomor urut kebun dalam Desa tersebut; bukan kode input yang diminta dari Petani.
   - `NO_POHON`: nomor identifikasi pohon yang ditetapkan sistem. Nomor ini tetap melekat pada ID pohon dan tidak berubah ketika pohon dipindahkan.
   - `KODE_VARIETAS`: kode varietas yang dipilih pada data pohon.
2. **Perubahan kode**: perubahan varietas memperbarui segmen terakhir. Pemindahan pohon ke kebun/Desa lain memperbarui segmen Desa dan nomor kebun berdasarkan lokasi barunya, namun mempertahankan nomor pohon. Setiap pembaruan tidak mengubah `trees.id`, histori, relasi pengukuran/aktivitas/panen, atau token QR.
3. **Pembentukan otomatis**: Petani tidak mengisi kode atau nomor urut. Sistem membentuk kode dari data wilayah, urutan kebun, nomor pohon, dan kode varietas yang tersimpan. Format panjang segmen mempertahankan nol di depan secara konsisten; contoh di atas ilustratif dan panjang final mengikuti sumber kode serta aturan sequence yang diverifikasi.
4. **Data belum lengkap**: jika Desa, nomor kebun, atau kode varietas belum tersedia/terverifikasi, jangan membuat kode sementara. Tampilkan status **Kode belum tersedia** hanya pada detail internal yang memerlukan identifikasi; ID hash tetap menjadi kunci relasi.
5. **QR**: QR menggunakan `public_token` acak yang terpisah dari kode identifikasi. Perubahan kode tampilan tidak meregenerasi token QR dan QR lama yang masih aktif tetap menunjuk ke pohon yang sama.
6. **Keunikan nomor**: implementasi wajib menetapkan sequence yang aman dari duplikasi dan penggunaan ulang. Kode tampilan tidak boleh menjadi satu-satunya constraint identitas atau relasi. Nomor pohon yang melekat saat perpindahan perlu diperiksa terhadap kemungkinan benturan tampilan di kebun tujuan, tanpa mengubah ID pohon.

### 2.4 Struktur Relasi dan Pengelompokan Target

Hierarki konseptual produk tetap **Desa → Blok → Kebun → Pohon**, dengan seluruh keterkaitan dijaga oleh foreign key berbasis ID hash:

```mermaid
flowchart LR
    V["Desa (villages)<br/>PK: id (hash)<br/>Kode tampilan: village_code"]
    B["Blok (blocks)<br/>PK: id (hash)<br/>FK: village_id (hash)<br/>Tanpa kode tampilan"]
    G["Kebun (gardens)<br/>PK: id (hash)<br/>FK target: block_id (hash, nullable saat belum lengkap)<br/>Tanpa kode tampilan"]
    T["Pohon (trees)<br/>PK: id (hash)<br/>FK: garden_id (hash)<br/>Kode identifikasi: turunan"]
    Q["QR Pohon (tree_qr_codes)<br/>FK: tree_id (hash)<br/>Publik: public_token acak terpisah"]

    V -->|"1 : N"| B
    B -->|"1 : N (setelah lokasi lengkap)"| G
    G -->|"1 : N"| T
    T -->|"1 : 1"| Q
```

---

## 3. Rancangan Alur Pembuatan Kebun Ringan & Pelengkapan Lokasi Petani

### 3.1 Prinsip Penggunaan Kembali Fitur "Lengkapi data" (Tanpa Alur Duplikat)

Pada implementasi web Petani saat ini, sudah tersedia pola pelengkapan bertahap yang terdiri atas:
1. Tombol **Daftarkan kebun** (`AddGardenWizardModal`) pada Dashboard Petani (`PetaniDashboardView`).
2. Seksi pengingat **Perlu dilengkapi** pada Dashboard Petani yang memeriksa data kebun yang belum terisi dan mengarahkan Petani melalui aksi **Lengkapi info kebun** ke halaman detail/dashboard kebun.
3. Banner status **Lengkapi data kebun** beserta modal **Lengkapi Data Kebun** (`editMode = 'complete'`) pada `PetaniGardenDashboard` dan `GardenDetailPage` (saat ini dipakai untuk melengkapi luas kebun `m²` serta patokan/deskripsi, dan sudah memuat field dasar `Desa` serta `Blok`).

> [!IMPORTANT]
> **Aturan Anti-Duplikasi UX**: Penyelesaian lokasi administratif kebun (`Provinsi`, `Kabupaten/Kota`, `Kecamatan`, `Desa`, dan `Blok`) **wajib menggunakan kembali** pengingat **Perlu dilengkapi** dan modal/aksi **Lengkapi Data Kebun** yang sudah ada tersebut. Dilarang menambahkan wizard "Lengkapi Lokasi" kedua, halaman onboarding wilayah terpisah, atau modal duplikat di luar alur **Lengkapi data** Petani.

### 3.2 Tahap 1 — Pembuatan Kebun Ringan dari Dashboard Petani

1. Setelah akun Petani dibuat dan login (alur *account-first* sesuai PRD), Petani menekan **Daftarkan kebun** pada Dashboard Petani.
2. Form pembuatan awal hanya meminta satu isian wajib: **Nama Kebun**.
3. Form awal tidak meminta Desa, Provinsi, Kabupaten/Kota, Kecamatan, Blok, luas kebun (`m²`), patokan/deskripsi, koordinat, atau kode/nomor. Form ini tidak membuat record Desa/Blok dan tidak menyimpan teks Desa sementara.
4. Setelah Petani menekan **Buat kebun**, record langsung tercatat pada daftar dan scope kepemilikannya tanpa status Draft. Sistem menampilkan penanda **Lokasi belum lengkap** serta akses ke fitur **Lengkapi data** yang sudah tersedia.
5. Saat penyimpanan berhasil:
   - Sistem membuat `gardens.id` berupa ID hash acak yang stabil dan langsung mengikat kepemilikan aktif (`garden_owners`) ke profil `Owner` milik akun Petani.
   - Tampilkan toast singkat: **Kebun berhasil dibuat. Lengkapi lokasi, blok, dan luas kebun melalui Lengkapi data.** Setelah toast, Petani tetap di dashboard; kartu kebun menampilkan status kelengkapan lokasi dan akses **Lengkapi data**. Jangan tampilkan layar sukses terpisah atau tombol **Nanti saja**.

### 3.3 Tahap 2 — Penyelesaian Lokasi Melalui Fitur "Lengkapi data"

```mermaid
flowchart TD
    A["Dashboard Petani: Daftarkan kebun"] --> B["Isi Nama Kebun"]
    B --> C["Simpan kebun (ID hash dibuat, kepemilikan Petani aktif)"]
    C --> D["Status kebun: Lokasi belum lengkap"]
    D --> E["Tampil di pengingat 'Perlu dilengkapi' Dashboard Petani & banner 'Lengkapi data kebun'"]
    E --> F["Buka modal 'Lengkapi Data Kebun' yang sudah tersedia"]
    F --> G["Isi Provinsi -> Kabupaten/Kota -> Kecamatan -> Desa -> Blok -> Luas m² (+ patokan/deskripsi opsional)"]
    G --> H{"Nama Desa cocok beberapa wilayah?"}
    H -->|"Ya"| I["Petani memilih wilayah administratif yang tepat secara eksplisit"]
    H -->|"Satu wilayah terkonfirmasi"| J["Validasi akses Blok & duplikasi nama kebun dalam Blok"]
    I --> J
    J --> K["Simpan relasi Desa kanonik & Blok"]
    K --> L["Perbarui status kelengkapan lokasi"]
```

1. **Penanda pada Dashboard Petani dan Dashboard Kebun**:
   - Pada seksi **Perlu dilengkapi**, tampilkan checklist kekurangan aktual: wilayah administratif kanonik, Blok, dan luas m². Patokan/deskripsi opsional dan tidak menahan aktivasi.
   - Pada kartu kebun tampilkan badge **Lokasi belum lengkap · Lengkapi data**. Jangan tampilkan nama Desa sementara. Kebijakan akses operasional sebelum lengkap masih terbuka.
2. **Isian pada modal "Lengkapi Data Kebun"**:
   - Membuka modal **Lengkapi Data Kebun** menampilkan seksi lokasi bertingkat dengan label permanen:
     1. **Provinsi**
     2. **Kabupaten/Kota** *(aktif setelah Provinsi dipilih)*
     3. **Kecamatan** *(aktif setelah Kabupaten/Kota dipilih)*
     4. **Desa** *(aktif setelah Kecamatan dipilih; Petani memilih Desa berdasarkan hierarki wilayah yang ditampilkan)*
     5. **Blok** *(aktif setelah Desa dipilih; menampilkan daftar nama Blok yang tersedia pada Desa tersebut tanpa kode tampilan)*
   - Field pencarian Desa mencari nama Desa saja dan hasilnya menampilkan nama Desa saja setelah parent administratif dipilih. Jangan menambahkan Kode Desa ke label atau mencocokkan kode pada pencarian Petani.
   - Nama Desa yang sama pada parent berbeda tetap dibedakan oleh parent dan ID referensi yang dipilih; jangan menyatukan berdasarkan teks nama. Bila nama berulang di dalam parent pilihan yang sama, tampilkan konteks administratif terkecil yang membedakan tanpa menampilkan kode.
   - Field **Nama Kebun**, **Luas Kebun (m²)**, dan **Patokan / Deskripsi** tetap berada di modal **Lengkapi Data Kebun** yang sama. Nama kebun, Provinsi/Kabupaten/Kecamatan/Desa kanonik, Blok dalam Desa tersebut, dan luas m² wajib sebelum aktivasi. Patokan/deskripsi opsional.
3. **Penyelesaian status**:
   - Setelah hierarki wilayah lengkap, Blok anak dari Desa terpilih, dan luas m² tersimpan, relasi lokasi kebun diperbarui dan indikator lokasi menjadi **Lengkap**. Kebun tidak menjalani transisi Draft ke Aktif pada rancangan ini.
4. **Operasi saat lokasi belum lengkap**:
   - Hak penggunaan pohon, QR, pengukuran, aktivitas/perawatan, panen, laporan, cuaca operasional, dan assignment sebelum lokasi lengkap belum ditentukan.
   - Jangan menerapkan larangan berbasis status Draft untuk rancangan ini; keputusan izin operasional harus disepakati sebelum perubahan API/database.

### 3.4 Pencegahan Penggabungan Otomatis Nama Desa yang Sama (*Anti-Auto-Merge*)

1. **Masalah domain**: Banyak desa/kelurahan di Indonesia memiliki nama yang persis sama pada kecamatan, kabupaten/kota, atau provinsi yang berbeda.
2. **Aturan ketat sistem**:
   - Kesamaan string `Nama Desa` saja (termasuk perbandingan *case-insensitive* atau *trimmed*) **dilarang keras** dipakai untuk menautkan kebun baru secara otomatis ke record `villages` yang sudah ada.
   - Karena form pembuatan kebun tidak meminta nama Desa, tidak ada pencocokan atau penggabungan Desa pada tahap tersebut. Saat pelengkapan, Desa dipilih berdasarkan hierarki administratif penuh.
   - Saat Petani membuka **Lengkapi Data Kebun**, sistem boleh menampilkan petunjuk *"Ditemukan beberapa desa bernama Sidomulyo, pilih Provinsi, Kabupaten/Kota, dan Kecamatan yang sesuai"*, tetapi pemilihan wilayah lengkap wajib dikonfirmasi oleh pengguna.
3. **Kesesuaian dengan batas role (Super Admin vs Petani)**:
   - Sesuai PRD, halaman pengelolaan master Desa dan master Blok tetap khusus untuk **Super Admin**.
   - Pembuatan kebun hanya menyimpan nama kebun dan relasi kepemilikannya. **Lengkapi data** menetapkan konteks lokasi menggunakan katalog Desa/Blok kanonik. Dataset kode Desa tetap menunggu keputusan sumber (`OD-02`); strategi penyimpanan kebun tanpa Blok diputuskan di `OD-03`; ketentuan minimal 30 Blok lazy/idempoten disepakati pada `OD-04`.

---

## 4. Dampak Rancangan Teknis Lintas Sistem

### 4.1 Dampak terhadap Relasi Data dan Scoping Akses

1. **Rantai relasi utama**:
   - Relasi target saat lokasi lengkap tetap `villages (1) ──< blocks (1) ──< gardens (1) ──< trees`.
   - Relasi **tidak lagi dikodekan** ke dalam string (`block_code`, `garden_code`, `tree_code`, `tree_identity_number`). Integritas hierarki bergantung sepenuhnya pada foreign key ID hash.
2. **Transisi kebun sebelum Blok dipilih**:
   - Pada runtime saat ini, kebun Draft dapat memiliki `gardens.block_id = NULL` dan `draft_village_name`; kebun operasional memiliki Blok dan Desa diperoleh melalui `gardens -> blocks -> villages`.
   - Pada rancangan target, kebun yang baru dibuat dari Nama Kebun saja belum memiliki `block_id`. Model penyimpanan untuk kebun tanpa Blok harus ditentukan pada keputusan target `OD-03`; status Draft tidak digunakan sebagai penanda produk.
3. **Dampak pada `TerritoryScopeService` dan kepemilikan**:
   - Cakupan akses role `petani` dihitung melalui tabel `garden_owners` (`owner_id` aktif → daftar `garden_id`). Karena `gardens.id` dan baris `garden_owners` langsung dibuat saat pembuatan kebun ringan, kebun berstatus **Lokasi belum lengkap** otomatis tetap berada dalam scope aman milik Petani pembuatnya dan terisolasi dari Petani lain.
   - Query yang menurunkan daftar Desa atau Blok yang dapat diakses pengguna dari daftar kebun (`gardens` join `blocks` join `villages`), serta query daftar kebun (`GardenController@index`, `GardenResource`), harus menggunakan relasi opsional (`LEFT JOIN` / null-safe eager loading `block?.village`) agar kebun dengan `block_id = NULL` tetap termuat utuh dan tidak terbuang oleh `INNER JOIN`.
   - Kebun dengan lokasi belum lengkap tetap berada dalam scope pemilik agar dapat dilengkapi. Izin operasi domain selama lokasi belum lengkap menunggu keputusan produk.
   - Pengelompokan wilayah harus melalui FK: pohon → kebun → blok → Desa kanonik. Tidak ada teks Desa sementara dari form awal yang dapat menjadi key grouping atau dasar auto-merge.
   - Semua opsi Blok yang diberikan ke kebun harus berasal dari Desa kanonik yang dipilih. Ketika Desa pertama kali digunakan, pastikan minimal 30 Blok awal tersedia secara lazy/idempoten. Jangan membuat Blok untuk seluruh katalog nasional saat import.

### 4.2 Dampak terhadap ID Entitas

1. **Pembangkitan ID**:
   - Model `Village`, `Block`, `Garden`, dan `Tree` beralih dari trait `HasUuids` ke generator ID hash acak terpusat yang memastikan keunikan sebelum/saat insert.
   - Tabel domain lain di luar keempat entitas tersebut (`users`, `owners`, `farmers`, `roles`, `permissions`, `durian_varieties`, `care_activities`, `harvest_seasons`, `harvest_sessions`, `harvest_records`, dll.) tetap mempertahankan PK masing-masing kecuali disepakati lain, **tetapi** seluruh kolom foreign key pada tabel-tabel tersebut yang menunjuk ke `villages.id`, `blocks.id`, `gardens.id`, atau `trees.id` wajib mengikuti tipe dan format ID hash target.
2. **Stabilitas pada operasi bisnis**:
   - Memperbarui lokasi kebun melalui **Lengkapi data**, memindahkan kebun antar-blok, mengganti nama entitas, mengubah varietas pohon, maupun melakukan *soft delete* dan *restore* dari Trash Bin mempertahankan ID hash yang sama.

### 4.3 Dampak terhadap Kode Desa (`village_code`)

1. **Penghentian logika lokal dan *cascade***:
   - Ketergantungan pada `BanyumasRegionData` (`[KodeKecamatan].[UrutDesa]`) untuk menghasilkan kode desa 5 karakter (`06.05`) dihentikan pada arsitektur target dan digantikan oleh referensi kode wilayah tingkat nasional (`OD-02`).
   - Fungsi `TerritoryCodeService::cascadeVillage()`, `rePrefixBlockCode()`, `refreshTreesOfBlock()`, dan `TreeIdentityNumberService::generateForTree()` dinonaktifkan/dipensiunkan karena perubahan `village_code` tidak lagi merambat ke entitas mana pun.
2. **Kapasitas dan keunikan kolom**:
   - Kolom `villages.village_code` saat ini bertipe `VARCHAR(10) NULL`. Mengingat kode wilayah administrasi desa/kelurahan nasional di Indonesia umumnya sepanjang 10 digit (`3302142005`) hingga 13 karakter dengan pemisah titik (`33.02.14.2005`), panjang kolom target perlu diperlebar (misalnya `VARCHAR(20) NULL`) setelah standar resmi ditetapkan (`OD-02`).
   - Kode desa bersifat opsional (`NULL`) hanya untuk record sementara/belum terverifikasi (bila opsi skema mengizinkannya), namun harus unik secara nasional untuk setiap record Desa terverifikasi.

### 4.4 Dampak terhadap Tampilan (Web Petani, Admin Filament, Mobile)

| Entitas | Atribut yang Ditampilkan di UI Target | Atribut yang Dilarang Ditampilkan sebagai Kode Pengguna |
|---|---|---|
| **Desa** | Nama Desa, `village_code` (jika tersedia), serta konteks Kecamatan, Kabupaten/Kota, dan Provinsi (wajib saat pencocokan/disambiguasi). | `villages.id` (hash). |
| **Blok** | Nama Blok (mis. `Blok 01` atau label pengelompokan) dan Nama Desa induk. | `blocks.id` (hash), `block_code`. |
| **Kebun** | Nama Kebun, konteks Desa & Blok bila tersedia, indikator **Lokasi belum lengkap**, status kebun, dan ringkasan metrik sesuai konteks halaman. | `gardens.id` (hash), `garden_code`, nomor urut kebun. |
| **Pohon** | Nama Pohon (jika diisi; jika kosong gunakan label deskriptif berbasis varietas & kebun asal, bukan kode sistem), Varietas, Kebun asal, Status kesehatan/tanaman, dan Tanggal tanam/umur. | `trees.id` (hash), `tree_code`, `tree_identity_number` (NIK). |

Penyesuaian spesifik antarmuka:
- **Form Daftarkan Kebun**: hanya menampilkan **Nama Kebun**; field *Nomor kebun* dihapus.
- **Pengingat "Perlu dilengkapi" (`PetaniDashboardView`)**:
   - Untuk kebun: mendeteksi status lokasi belum lengkap di samping luas (`m²`) dan patokan/deskripsi, dengan tombol aksi tetap mengarah ke alur **Lengkapi data kebun** yang sama.
  - Untuk pohon: mengganti judul pengingat yang saat ini memakai `Pohon ${tree_identity_number || tree_code}` menjadi nama pohon atau nama varietas beserta kebun asal.
  - **Pencarian & Filter**: daftar Desa, Blok, dan Kebun memakai pola filter Wilayah bertingkat sesuai halaman, dengan filter/pagination sisi server dan chip filter aktif. Pencarian entitas operasional menggunakan nama yang terlihat, bukan kode. Filter Kebun dapat memilih Desa lalu Blok; pencarian global Kebun/Pohon mengikuti nama entitas dan relasi nama yang ditetapkan pada kontrak pencarian. Detail interaksi ada pada [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](./TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md).

### 4.5 Dampak terhadap REST API (`/api/v1`)

1. **Validasi identifier (Route & FormRequest)**:
   - Seluruh validasi `'uuid'` untuk parameter dan field `id` / `village_id` / `block_id` / `garden_id` / `tree_id` (termasuk pada `VillageRequest`, `BlockRequest`, `GardenRequest`, `TreeRequest`, `CareActivityRequest`, `TreeMeasurementRequest`, `FertilizationRecordRequest`, `SprayingRecordRequest`, `FloweringRecordRequest`, `FruitDevelopmentRecordRequest`, `HarvestSeasonRequest`, `HarvestSessionRequest`, `HarvestRecordRequest`, `FarmerAssignmentRequest`, `ActivityPhotoUploadRequest`, dan `SyncPushRequest`) harus diperbarui ke aturan validasi format ID hash target.
   - Selama masa transisi klien (khususnya aplikasi mobile yang belum diperbarui), validator dapat menerima format transisi atau memanfaatkan lapisan kompatibilitas sesuai strategi migrasi.
2. **Kontrak endpoint Kebun**:
   - `POST /api/v1/gardens`:
   - Mendukung pembuatan kebun ringan oleh Petani dengan `name` wajib saja, tanpa mewajibkan informasi Desa atau `block_id` pada saat pembuatan awal.
     - Menghapus kewajiban/generasi `garden_code` maupun parameter `garden_number`.
   - `PUT /api/v1/gardens/{id}` (dipakai oleh modal **Lengkapi Data Kebun** dan **Edit Info Kebun**):
     - Menerima penyelesaian data wilayah (`province`, `regency`, `district`, `village_id` / konfirmasi desa, dan `block_id`) bersama `name`, `area_m2`, `address`, dan `description`.
     - Memvalidasi bahwa `block_id` berstatus disetujui/aktif dan berada di bawah Desa dengan konteks wilayah administratif yang dipilih, serta menegakkan pemeriksaan duplikasi nama kebun di dalam `block_id` tersebut.
3. **Kontrak referensi wilayah bertingkat**:
   - Endpoint opsi wilayah registrasi/pelengkapan perlu menyediakan query bertingkat (`provinsi` → `kabupaten/kota` → `kecamatan` → `desa` → `blok`) atau pencarian desa berpaginasi dengan konteks wilayah penuh agar klien web dan mobile tidak menarik ratusan ribu baris wilayah nasional dalam satu respons `registrationOptions()`.
4. **Kontrak endpoint Pohon**:
   - `POST /api/v1/trees` tidak meminta kode dari klien; sistem membentuk kode identifikasi setelah relasi Kebun, Desa, dan Varietas tervalidasi. Resource pohon mengembalikan kode tampilan terpisah dari ID internal. `PUT /api/v1/trees/{id}` memperbarui kode tampilan otomatis bila varietas/lokasi berubah, tanpa menerima kode manual.
5. **Payload Resource JSON**:
   - `GardenResource` menyertakan indikator kelengkapan lokasi yang eksplisit (mis. `is_location_complete` / `location_status`) serta objek konteks wilayah yang aman terhadap `block = null`; tidak ada nama Desa sementara dari form awal.

### 4.6 Dampak terhadap Database (MariaDB)

Berdasarkan inventaris `DATA_DICTIONARY.md` dan migrasi terbaru (`care_activities`), perubahan ID ke hash acak memengaruhi **4 primary key** dan **seluruh kolom referensi** di bawah ini:

| Entitas Target | Primary Key | Kolom Foreign Key / Referensi Terdampak di Tabel Lain |
|---|---|---|
| **Desa (`villages`)** | `villages.id` | `blocks.village_id`, `users.village_id` *(serta `gardens.village_id` apabila dipilih pada `OD-03`)*. |
| **Blok (`blocks`)** | `blocks.id` | `gardens.block_id` *(menjadi `NULL`-able bila mengikuti Opsi A/B `OD-03`)*, `block_farmers.block_id`. |
| **Kebun (`gardens`)** | `gardens.id` | `garden_owners.garden_id`, `garden_farmers.garden_id`, `trees.garden_id`, `care_activities.garden_id`, `harvest_seasons.garden_id`, `harvest_sessions.garden_id`, `harvest_records.garden_id`, `monitoring_areas.garden_id`, `weather_records.garden_id`, serta *composite unique/FK* pada `trees(id, garden_id)`, `harvest_seasons(id, garden_id)`, `harvest_sessions(season_id, garden_id)`, dan `harvest_records(session_id, garden_id)` + `(tree_id, garden_id)`. |
| **Pohon (`trees`)** | `trees.id` | `tree_measurements.tree_id`, `tree_qr_codes.tree_id`, `care_activities.tree_id`, `fertilization_records.tree_id`, `spraying_records.tree_id`, `flowering_records.tree_id`, `fruit_development_records.tree_id`, `harvest_records.tree_id`. |
| **Polimorfik & Log** | *(String ID)* | `activity_photos.activity_id` *(ketika `activity_type = 'tree'`)*, `audit_logs.record_id` (`VARCHAR(100)`), `sync_logs.entity_id` (`VARCHAR(100)`). |

Ketentuan skema dan migrasi database:
1. **Kolasi dan indeks**: Jika format ID hash yang dipilih pada `OD-01` bersifat *case-sensitive* (mis. `base62` atau `base64url`), seluruh kolom PK dan FK wajib menggunakan charset/collation biner (`ascii_bin`) di MariaDB agar dua hash yang berbeda huruf besar/kecil tidak memicu `Duplicate entry` dan agar foreign key constraint valid secara identik. Jika memakai `hex` lowercase atau `base32` satu-kasus, `ascii_general_ci` / `ascii_bin` sama-sama aman dan lebih hemat indeks dibanding `utf8mb4` (1 byte vs 4 byte per karakter).
2. **Constraint tabel `trees`**: Runtime mewajibkan `trees.tree_code` dan membatasi keunikan per kebun. Pada target, tentukan apakah kolom ini dipetakan menjadi kode tampilan baru atau kode tampilan dihitung dari atribut sequence tersimpan; jangan menghapus/mengubah constraint sebelum seluruh data lama direkonsiliasi dan kode target dapat dibentuk. Kode tampilan bukan PK/FK.
3. **Aturan anti-duplikasi (`TerritoryDuplicateGuard`)**:
   - Keunikan nama Desa yang terverifikasi harus dievaluasi pada lingkup **`province + regency + district + name`** (atau `village_code` nasional), bukan hanya `district + name`, karena nama kecamatan yang sama lazim ditemukan di kabupaten berbeda.
   - Keunikan nama Kebun tetap diperiksa per `block_id` (termasuk terhadap record di Trash Bin / `withTrashed()`) saat `block_id` dipilih atau diperbarui melalui **Lengkapi data**. Kebijakan duplikasi nama sebelum lokasi diketahui perlu ditentukan tanpa mengandalkan nama Desa sementara yang tidak dikumpulkan.
4. **Migrasi data deterministik via tabel pemetaan**:
   - Saat migrasi dijalankan atas database berisi data, sistem membuat satu nilai ID hash acak baru untuk setiap UUID lama pada keempat tabel dan menyimpannya ke tabel pemetaan permanen/transisi (mis. `entity_id_migrations`: `entity_type`, `legacy_id`, `new_id`, `migrated_at`).
   - Pembaruan PK dan seluruh FK (termasuk *composite FK* panen dan `activity_photos` bertipe `tree`) dijalankan secara transaksional/terkendali dalam mode pemeliharaan sehingga tidak ada relasi yatim (*orphan*), *soft delete* (`deleted_at`) tetap utuh, dan riwayat `audit_logs` tetap dapat ditelusuri kembali melalui tabel pemetaan.

### 4.7 Dampak terhadap QR Code dan Halaman Publik

1. **Pemisahan mutlak Token QR dari ID Hash**:
   - Tabel `tree_qr_codes` tetap menggunakan `public_token` acak tersendiri (saat ini 40 karakter alfanumerik dari `TreeQrCodeService`) untuk membentuk tautan publik `/t/{public_token}` dan endpoint `/api/v1/public/trees/{public_token}`.
   - `trees.id` (hash internal) **dilarang** dipakai di dalam URL QR, gambar QR, maupun payload JSON/HTML publik.
2. **Kontinuitas stiker QR yang sudah dicetak**:
   - Migrasi `trees.id` dari UUID ke ID hash hanya memperbarui kolom relasi internal `tree_qr_codes.tree_id`. Nilai `public_token` dan `qr_code` yang sudah aktif **tidak di-regenerasi**, sehingga seluruh label/stiker QR fisik yang telah terpasang di kebun tetap dapat dipindai tanpa cetak ulang.
   - Operasi regenerasi QR oleh pengguna berwenang tetap hanya memutar `public_token`, tanpa menyentuh `trees.id`.
3. **Penyesuaian tampilan publik (`PublicTreePresenter`) dan cetak label**:
   - Field `tree_code` dikeluarkan dari whitelist default/presentasi publik target; identitas pohon pada halaman publik menggunakan `tree_name` (jika tersedia), `variety`, `garden.name`, umur/tanggal tanam, status, pengukuran terakhir, foto publik, dan `general_location` sesuai konfigurasi `public_fields`.
   - Resolusi `general_location` (`Desa, Kecamatan, Kabupaten/Kota, Provinsi`) wajib dibuat *null-safe*: apabila pohon berada pada kebun yang lokasinya masih **Belum lengkap** (`block` belum terisi), halaman publik menampilkan informasi wilayah sejauh yang telah terverifikasi atau menyembunyikan baris lokasi umum tanpa melempar error server.
   - Isi dan tata letak label fisik pohon mengikuti [`TREE_PRINTED_LABEL_SPEC.md`](./TREE_PRINTED_LABEL_SPEC.md): kartu ID-1 landscape yang padat; QR proporsional berada di kiri dan kode singkat kebun+nomor urut pohon di kanan, sejajar vertikal sebagai satu grup terpusat; logo Telkom University berada di pusat QR. Preview desktop dan mobile, lembar cetak, serta cetak satu pohon/per kebun harus mempertahankan komposisi landscape yang sama. Awalan label dapat diatur per kebun dan boleh sama di kebun lain; kode label tidak dipakai sebagai identitas unik global. Nama kebun, nama pohon, varietas, umur/tanggal tanam, URL, dan token QR mentah tidak dicetak sebagai teks. Preview pada UI administrasi boleh tetap menampilkan metadata yang tidak masuk ke hasil cetak.
   - Petani dapat mencetak satu lembar QR dari Dashboard Kebun. Hasil hanya mencakup pohon dalam kebun yang dipilih dan berada dalam scope akses Petani; template mengikuti lembar QR admin yang ada.

### 4.8 Dampak terhadap Aplikasi Mobile Offline-First dan Sinkronisasi

1. **Skema dan migrasi SQLite (`durian_farm_offline.db`)**:
   - Kolom `id` dan kolom relasi (`village_id`, `block_id`, `garden_id`, `tree_id`) pada SQLite bertipe `TEXT`, sehingga secara penyimpanan dasar kompatibel dengan string ID hash, tetapi memerlukan kenaikan `currentVersion` (dari versi `2` ke versi berikutnya secara aditif sesuai aturan `MOBILE_SQLITE_SCHEMA.md`) untuk:
     - Menjadikan atribut lokasi kebun di tabel lokal `gardens` mendukung kebun yang belum memiliki `block_id` dan menyimpan indikator kelengkapan yang diperlukan;
     - Menyediakan kode identifikasi tampilan yang dibentuk server pada model lokal `trees`, terpisah dari ID pohon;
     - Memperbarui indeks lokal bila ada perubahan kolom pencarian.
   - Query pembacaan daftar kebun lokal di repository Flutter (`gardens` → `blocks` → `villages`) wajib menggunakan `LEFT JOIN` agar kebun dengan lokasi belum lengkap tetap tampil di perangkat mobile dan tidak dianggap hilang.
2. **Bootstrap dan Delta Pull (`/api/v1/sync/bootstrap`, `/sync/changes`, `/sync/pull`)**:
   - Delta sync mengurutkan perubahan dengan `(timestamp ASC, id ASC)` dan tombstone dengan `(deleted_at ASC, id ASC)`. Kolasi pengurutan `id` pada query server dan validasi cursor harus konsisten dengan kolasi kolom ID hash (khususnya bila memakai encoding *case-sensitive*) agar paginasi `next_cursor` tetap deterministik dan tidak melewatkan record.
   - Saat aplikasi mobile pertama kali disinkronkan setelah server bermigrasi dari UUID ke ID hash, snapshot `bootstrap` penuh wajib dijalankan dalam satu transaksi SQLite untuk menggantikan cache master UUID lama secara bersih (atau memetakan cache lokal) sebelum menerima delta pull baru, **tanpa menghapus** baris `sync_queue` dan `photo_queue` milik pengguna yang belum terkirim.
3. **Kompatibilitas Batch Push (`/api/v1/sync/push`) dan Upload Foto Offline**:
   - Risiko kritis transisi: petugas/Petani di lapangan tanpa sinyal dapat merekam pengukuran, perawatan, panen, atau foto secara offline sebelum server cutover—sehingga payload di dalam `sync_queue` dan `photo_queue` masih berisi `garden_id` atau `tree_id` berformat UUID lama ketika sinyal kembali pasca-migrasi.
   - Untuk mematuhi prinsip keselamatan data offline (`OFFLINE_SYNC_CONTRACT.md` §5–§6: antrean valid tidak boleh hilang atau gagal permanen akibat perubahan kontrak), endpoint `/api/v1/sync/push` dan `/api/v1/activity-photos` selama periode kompatibilitas transisi harus:
     1. Menerima baik ID hash baru maupun UUID lama pada field referensi `garden_id` / `tree_id`;
     2. Menerjemahkan UUID lama ke ID hash baru melalui tabel pemetaan `entity_id_migrations` di sisi server sebelum pemeriksaan `TerritoryScopeService` dan penyimpanan database;
     3. Tetap mempertahankan `client_transaction_id` sebagai kunci idempotensi transaksi klien.

---

## 5. Keputusan yang Masih Perlu Disepakati (*Open Decisions*)

Seluruh poin di bawah ini berstatus **`BELUM DIPUTUSKAN`** dan tidak boleh diasumsikan telah final oleh implementator sebelum ada persetujuan eksplisit pemilik produk dan arsitek teknis:

### OD-01 — Format Teknis ID Hash Acak
- **Hal yang perlu diputuskan**:
  1. Skema encoding dan panjang karakter, misalnya:
     - *Opsi 1*: Hex lowercase dari 16 byte CSPRNG (`32` karakter `[0-9a-f]`, entropi 128-bit) — *case-insensitive* alami, aman di seluruh kolasi DB, URL-safe, tanpa karakter mirip yang membingungkan parser.
     - *Opsi 2*: Crockford Base32 lowercase (`26` karakter `[0-9a-hjkmnp-tv-z]`, entropi ~128-bit) — lebih ringkas dan tetap satu-kasus (*case-insensitive* aman).
     - *Opsi 3*: Base62 / Base64url (`22` karakter, entropi ~128-bit) — paling pendek, tetapi *case-sensitive* sehingga **wajib** memakai kolasi `ascii_bin` di seluruh PK/FK MariaDB.
  2. Apakah pembangkitan ID untuk `villages`, `blocks`, `gardens`, dan `trees` murni dilakukan oleh server (karena saat ini pembuatan master/kebun/pohon hanya melalui API online), ataukah perlu disiapkan untuk pembuatan entitas offline di masa depan.

### OD-02 — Sumber Resmi dan Tata Kelola Kode Desa Nasional
- **Hal yang perlu diputuskan**:
  1. Sumber otoritatif kode desa tingkat Indonesia yang diadopsi: **Kode Wilayah Administrasi Pemerintahan Kemendagri** (Kepmendagri terbaru, format bertitik mis. `33.02.14.2005` atau 10 digit `3302142005`) atau **Kode Wilayah BPS**.
  2. Format penyimpanan dan tampilan kanonik (menggunakan titik pemisah atau digit murni) serta mekanisme penyediaan/pembaruan dataset Provinsi, Kabupaten/Kota, Kecamatan, dan Desa di backend.
  3. Kebijakan apabila desa tempat kebun berada merupakan desa pemekaran baru yang belum masuk ke rilis dataset nasional yang dimuat sistem (apakah Super Admin dapat menambahkan desa terverifikasi sementara dengan penanda khusus tanpa mengarang kode nasional).

### OD-03 — Mekanisme Penyimpanan Kebun Sebelum Blok Dipilih
**Keputusan produk terbaru:** Petani membuat kebun hanya dengan Nama Kebun; record langsung tercatat tanpa status Draft dan tanpa `draft_village_name`. Runtime sekarang sudah memiliki pola Draft dengan `block_id` nullable, tetapi keputusan target perlu memastikan penyimpanan kebun tanpa Desa/Blok tidak lagi bergantung pada status Draft. Tentukan apakah pola nullable yang ada dapat dipakai dengan indikator kelengkapan terpisah atau perlu model lain. Jangan membuat record `villages`/`blocks` pada tahap awal. Saat lokasi dilengkapi, gunakan ID Desa/Blok kanonik dan pertahankan ID kebun yang sama.

Dashboard menandai kelengkapan lokasi secara terpisah dari status siklus hidup kebun. Apakah operasi domain diperbolehkan sebelum lokasi lengkap masih menjadi keputusan produk. Migrasi dari schema runtime `block_id NOT NULL` harus additive/terencana, mempertahankan kebun lama, dan tidak menghapus atau memindahkan data historis.

### OD-04 — Pemicu Penyediaan Minimal 30 Blok Awal
**Keputusan produk:** setiap Desa yang mulai digunakan untuk kebun harus memiliki minimal 30 Blok awal (`Blok 01`–`Blok 30`). Sediakan Blok secara lazy dan idempoten saat Desa pertama kali dipakai dalam alur **Lengkapi data**. Jangan membuat Blok untuk seluruh katalog nasional saat import. Blok tambahan boleh ditambahkan sesuai kebutuhan dan permission. Implementasi harus memastikan retry/permintaan bersamaan tidak menimbulkan duplikasi.

### OD-05 — Penanganan Kode Lama dan Migrasi Kode Pohon
- **Hal yang perlu diputuskan**:
  1. Perlakuan atas nilai kode lama yang sudah tersimpan pada database berjalan:
     - Apakah dipertahankan sementara pada kolom legacy *read-only* (disembunyikan dari UI reguler, namun tersimpan untuk jejak audit dan referensi rekonsiliasi) lalu dihapus pada migrasi fase berikutnya, atau langsung diarsipkan ke tabel histori migrasi.
  2. Migrasi kode lama menjadi kode tampilan target: tetapkan strategi backfill, nomor kebun dalam Desa, nomor pohon permanen yang unik, rekonsiliasi kode lama duplikat, dan kompatibilitas pencarian selama transisi. Jangan mengubah ID internal atau token QR saat kode tampilan diperbarui.

---

## 6. Tata Kelola Dokumen & Kriteria Penerimaan Target

### 6.1 Aturan Penyelarasan Dokumen
1. Dokumen ini (`ID_AND_TERRITORY_CODE_SPEC.md`) serta PRD/Design Spec bertanda `DRAFT` merepresentasikan rancangan target.
2. Dokumen spesifikasi runtime berstatus `VERIFIED` (`DATA_DICTIONARY.md`, `API_CONTRACTS_V1.md`, `OFFLINE_SYNC_CONTRACT.md`, `MOBILE_SQLITE_SCHEMA.md`, `BUSINESS_RULES.md`) **wajib tetap merepresentasikan implementasi yang sedang berjalan** dan tidak boleh ditulis ulang seolah skema ID hash sudah aktif sebelum kode dan migrasi benar-benar diterapkan serta diverifikasi.
3. Sesuai `AGENTS.md`, implementasi perubahan ini diklasifikasikan sebagai **`Breaking` / `Large`**. Keputusan `OD-04` (minimal 30 Blok untuk Desa yang mulai dipakai, dibuat lazy/idempoten) telah disepakati pengguna. Keputusan terbuka lainnya (`OD-01`, `OD-02`, `OD-03`, `OD-05`) tetap perlu ditangani sebelum perubahan migrasi database, endpoint `/api/v1`, atau skema SQLite mobile yang bergantung padanya.

### 6.2 Kriteria Penerimaan Target (Saat Implementasi Dilakukan)
- [ ] `villages.id`, `blocks.id`, `gardens.id`, dan `trees.id` menggunakan ID hash acak yang unik, *opaque*, dan tidak pernah berubah saat nama, parent, varietas, atau status lokasi berubah.
- [ ] Kode identifikasi pohon ditampilkan dengan format `[KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]`; ID hash internal tetap terpisah dan tidak ditampilkan.
- [ ] Kode pohon berubah saat varietas atau lokasi pohon berubah, tetapi `trees.id`, histori, relasi, dan token QR tetap sama.
- [ ] Petani dapat membuat kebun baru dengan hanya mengisi **Nama Kebun**; record langsung tercatat tanpa status Draft dan tanpa nama Desa sementara.
- [ ] Dashboard menampilkan kebun dengan penanda **Lokasi belum lengkap** sampai data lokasi wajib diisi melalui fitur **Lengkapi data** yang sudah tersedia.
- [ ] Penyelesaian Provinsi, Kabupaten/Kota, Kecamatan, Desa, dan Blok memakai kembali pengingat **Perlu dilengkapi** dan fitur **Lengkapi data** yang sudah tersedia di dashboard/detail kebun Petani tanpa alur pelengkapan duplikat.
- [ ] Nama Desa yang sama tanpa konfirmasi wilayah administratif lengkap tidak pernah otomatis digabung atau ditautkan ke Desa di wilayah lain.
- [ ] Seluruh foreign key, endpoint `/api/v1`, log audit, dan *soft delete* tetap konsisten tanpa memutus histori perawatan maupun panen.
- [ ] Halaman dan API QR publik tetap memakai `public_token` terpisah, mempertahankan validitas stiker QR aktif saat migrasi ID pohon, serta tidak membocorkan ID hash atau data internal.
- [ ] Aplikasi mobile offline-first mendukung kebun berstatus lokasi belum lengkap, menampilkan pohon tanpa ketergantungan pada `tree_code`, dan memiliki jalur kompatibilitas yang memproses aman antrean `sync_queue`/`photo_queue` pra-migrasi.
