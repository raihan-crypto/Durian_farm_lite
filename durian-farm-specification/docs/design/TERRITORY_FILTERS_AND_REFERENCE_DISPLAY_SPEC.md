# Design Spec — Filter Wilayah dan Tampilan Referensi

- **Status**: `DRAFT` — rancangan target, belum diterapkan pada kode aplikasi atau API
- **Versi**: 1.1
- **Tanggal**: 2026-12-11
- **Cakupan**: Pola filter Desa, Blok, dan Kebun; pemilihan wilayah bertingkat; tampilan kode pada katalog referensi Admin
- **Dokumen terkait**: [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](./NATIONAL_TERRITORY_CATALOG_SPEC.md), [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md), [`TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC.md`](./TERRITORY_GARDEN_DARKMODE_DESIGN_SPEC.md), [`PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md`](../business/PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md), [`PRD_KEBUN_DAN_WILAYAH.md`](../business/PRD_KEBUN_DAN_WILAYAH.md)

## 1. Prinsip

- Buat filter mudah dipahami dengan pilihan yang relevan pada halaman tersebut; jangan menampilkan semua filter wilayah sekaligus.
- Gunakan satu pola komponen **Wilayah** yang konsisten dan bertingkat. Data opsi dicari/dimuat sesuai kebutuhan dari server, bukan dengan mengirim seluruh katalog nasional ke browser.
- Bedakan identitas teknis referensi dari label yang dibutuhkan pengguna. Petani memilih Desa lewat nama setelah parent administratif dipilih; kode tidak menjadi label atau kunci pencarian UI.
- Filter, pencarian, pagination, dan hasil tetap tunduk pada scope akses server. Filter UI tidak memberi akses tambahan.
- Opsi wilayah dalam filter operasional hanya berasal dari wilayah yang memiliki data operasional terpakai dan masuk dalam scope Admin. Filter tidak menawarkan seluruh wilayah katalog nasional.
- Daftar operasional Admin secara default hanya berisi Desa/Blok yang sudah digunakan kebun. Katalog nasional adalah konteks terpisah.

## 2. Pola Kontrol dan Perilaku

Keadaan awal halaman hanya menampilkan pencarian dan satu tombol filter:

`Cari nama…` · `Filter`

- **Cari nama…** mencari nama entitas pada halaman aktif. Input tidak mencari kode Desa, kode induk, ID hash, atau kode entitas yang tidak ditampilkan.
- **Filter** membuka satu panel yang berisi filter **Wilayah** bertingkat, serta **Status** hanya jika status bisnis yang jelas memang relevan di halaman itu. Jangan tampilkan deretan dropdown wilayah atau status di halaman sebelum pengguna membuka panel.
- Di mobile panel dapat berupa drawer/bottom sheet; di desktop gunakan panel ringkas yang dapat dioperasikan dengan keyboard. Sediakan aksi **Terapkan** bila pilihan tidak langsung diterapkan, dan **Reset** di dalam panel.
- Tombol **Filter** menampilkan jumlah filter aktif bila ada. Filter terpilih juga ditampilkan sebagai chip yang dapat dilepas satu per satu; Reset menghapus filter namun tidak menghapus teks pencarian kecuali aksi diberi label **Reset semua**.
- Tampilkan jumlah hasil bila tersedia dari respons server. Search dan perubahan filter mengembalikan pagination ke halaman pertama.
- Debounce pencarian teks; hindari request untuk setiap ketikan. Loading, kosong, tidak ada hasil, gagal memuat, dan akses ditolak mempunyai state yang berbeda.
- Ketika nilai parent berubah, semua nilai anak dikosongkan. Pilihan berikutnya tersedia setelah parent dipilih.
- Pilihan Provinsi, Kabupaten/Kota, Kecamatan, Desa, dan Blok hanya memuat opsi yang memiliki entitas operasional terpakai pada halaman/filter terkait. Tetap sediakan pencarian di daftar opsi aktif agar pemilihan efisien saat jumlahnya bertambah.
- Hasil dan opsi tetap dipaginasi/dimuat saat dicari; jangan mengambil seluruh katalog nasional atau mengandalkan batas record awal yang arbitrer.

### Definisi wilayah aktif/terpakai

Dalam filter daftar operasional, **aktif/terpakai** berarti memiliki hubungan ke data operasional yang belum dihapus secara lunak, bukan sekadar status aktif pada katalog atau status persetujuan.

- **Blok** tersedia di filter ketika memiliki sedikitnya satu Kebun yang tidak dihapus.
- **Desa** tersedia di filter ketika memiliki sedikitnya satu Blok terpakai melalui Kebun yang tidak dihapus.
- **Provinsi, Kabupaten/Kota, dan Kecamatan** tersedia hanya jika pada tingkat di bawahnya terdapat Desa/Blok/Kebun yang memenuhi definisi terpakai di atas dan terlihat dalam scope Admin.
- Filter Status, bila digunakan, hanya mempersempit hasil di dalam data operasional terpakai tersebut; filter status tidak memasukkan Blok kosong atau wilayah katalog yang belum digunakan.
- **Kebun** tersedia pada filter Desa/Blok bila kebun berada dalam scope Admin, tidak dihapus, dan mempunyai relasi wilayah yang lengkap/valid. Kebun yang belum mempunyai relasi wilayah tetap dapat ditemukan lewat pencarian nama atau daftar tanpa filter wilayah, tetapi tidak menjadi opsi wilayah.
- Blok awal kosong (`Blok 01`–`Blok 30`) tidak membuat Desa atau parent-nya muncul sebagai terpakai.
- Menghapus, memindahkan, atau memulihkan Kebun harus memperbarui opsi wilayah secara konsisten. Wilayah hilang dari filter saat tidak lagi mempunyai data operasional terpakai; katalog referensinya tetap ada.
- Bila ada kebijakan status Kebun selain soft delete, definisi status yang dihitung harus disepakati sebelum implementasi. Jangan menyimpulkan `aktif` hanya dari label status yang belum didefinisikan.

## 3. Tingkat Wilayah per Halaman

| Halaman | Pencarian | Urutan filter wilayah | Default daftar |
|---|---|---|---|
| **Desa operasional** | Nama Desa | Provinsi → Kabupaten/Kota → Kecamatan | Desa yang sudah digunakan oleh kebun |
| **Blok operasional** | Nama Blok | Provinsi → Kabupaten/Kota → Kecamatan → Desa | Blok yang sudah digunakan oleh kebun |
| **Kebun** | Nama Kebun | Desa → Blok; konteks parent dapat ditelusuri melalui pilihan Wilayah | Kebun dalam scope akses pengguna |

Halaman Kebun dapat menyediakan filter kelengkapan lokasi (lengkap/belum lengkap) bila kedua keadaan itu sudah menjadi status produk yang konsisten. Filter pemilik hanya ditambahkan pada halaman Admin jika izin dan kebutuhan kerja Admin mendukungnya. Filter tambahan tidak ditampilkan di area utama; tempatkan di panel **Filter**. Jangan menyamakan status kebun dengan status kelengkapan lokasi.

Pada halaman Desa dan Blok operasional, label opsi wilayah berasal dari katalog referensi nasional, tetapi opsi yang ditawarkan merupakan irisan parent wilayah dengan Desa/Blok/Kebun terpakai yang dapat diakses. Mode Katalog Referensi terpisah dari daftar dan filter operasional serta mengikuti permission.

## 4. Pemilihan Desa oleh Petani

- Alur pelengkapan data kebun tetap mengurutkan Provinsi → Kabupaten/Kota → Kecamatan → Desa → Blok.
- Setelah parent administratif dipilih, opsi Desa menampilkan **nama Desa saja**, misalnya `Alue Bagok`. Pencarian pada field Desa mencari nama Desa saja, tidak mencocokkan kode referensi/kode tampilan.
- Relasi yang disimpan memakai ID referensi/entitas yang stabil, bukan teks nama. Nama yang sama di parent yang berbeda tetap merupakan pilihan berbeda karena konteks parent dan ID berbeda.
- Jangan menampilkan format `Nama Desa (Kode)` atau menambahkan kode sebagai fallback saat nama berulang. Kode tidak diperlukan untuk memilih di dalam parent yang sudah ditetapkan.
- Jika ada nama Desa berulang dalam parent pilihan yang sama, desain opsi harus menambahkan konteks administratif terkecil yang membedakan hasil tanpa menampilkan kode. Kasus tersebut harus ditangani berdasarkan data katalog, bukan dengan menyatukan record berdasarkan nama.
- Opsi Blok menampilkan nama Blok saja di bawah Desa yang dipilih. Pencarian Blok menggunakan nama Blok.

## 5. Tabel Katalog Referensi Admin

Tabel utama menampilkan kolom:

| Kolom | Konten |
|---|---|
| **Kode Referensi** | Satu kode resmi untuk record wilayah yang sedang ditampilkan, bila tersedia. |
| **Nama Wilayah** | Nama Provinsi/Kabupaten/Kota/Kecamatan/Desa. |
| **Tingkat** | Jenis level administratif. |
| **Wilayah Administratif** | Nama parent sebagai jalur yang mudah dibaca, misalnya `Kecamatan Anjiy · Kabupaten Anjiy · Provinsi Anjoy`; level yang tidak memiliki parent dapat memakai tanda `—`. |

- Sembunyikan **Kode Induk** dan **Sumber / Versi** dari tabel utama. Jangan tampilkan dua kode yang bersaing sebagai identitas visual.
- Label **Wilayah Administratif** dipakai alih-alih **Keterangan**, karena isinya adalah konteks parent terstruktur, bukan catatan bebas.
- Metadata kode induk, sumber dataset, versi, tanggal efektif, dan provenance tetap tersimpan/tersedia untuk relasi, audit, impor, koreksi, dan pemeliharaan dataset. Menyembunyikan kolom tabel bukan instruksi menghapus data internal.
- Pencarian katalog referensi Admin dapat mencakup nama wilayah. Kode Referensi tetap menjadi kolom untuk inspeksi/rekonsiliasi, tetapi pencarian berdasarkan kode bukan bagian dari kebutuhan alur Petani.

## 6. Kriteria Penerimaan Target

- [ ] Keadaan awal halaman menampilkan pencarian dan satu tombol **Filter**; filter wilayah/status tidak memenuhi area halaman sebelum dibuka.
- [ ] Panel Filter berisi Wilayah bertingkat dan Status hanya jika relevan; tombol menunjukkan jumlah filter aktif, chip dapat dihapus, dan Reset membersihkan pilihan filter.
- [ ] Opsi wilayah hanya berasal dari wilayah dengan data operasional terpakai yang terlihat oleh Admin, bukan seluruh katalog nasional.
- [ ] Blok kosong tidak mengaktifkan wilayah. Desa aktif melalui Blok terpakai; Blok aktif melalui Kebun yang tidak dihapus.
- [ ] Kebun tanpa relasi wilayah lengkap tetap bisa ditemukan tanpa filter wilayah dan tidak membentuk opsi Provinsi/Desa/Blok.
- [ ] Penghapusan, pemindahan, dan pemulihan Kebun memperbarui himpunan opsi filter sesuai data terpakai.
- [ ] Pencarian pada opsi wilayah aktif tersedia agar daftar opsi yang tumbuh tetap mudah digunakan.
- [ ] Tingkat filter berbeda sesuai halaman: Desa sampai Kecamatan, Blok sampai Desa, Kebun sampai Blok.
- [ ] Opsi child bergantung pada parent; mengubah parent membersihkan filter anak.
- [ ] Opsi wilayah dicari/dimuat sesuai kebutuhan dan tidak dibatasi pada record awal yang arbitrer.
- [ ] Daftar operasional Admin tidak tercampur dengan seluruh katalog nasional.
- [ ] Pemilihan Desa oleh Petani menampilkan nama Desa saja dan pencarian tidak menerima kode.
- [ ] Nama Desa sama tidak digabungkan; identitas tersimpan memakai relasi ID dan parent administratif.
- [ ] Tabel katalog Admin menampilkan satu kolom Kode Referensi dan Wilayah Administratif; Kode Induk serta Sumber/Versi tidak tampil pada tabel utama.
- [ ] Metadata internal kode induk dan provenance tetap dipertahankan.
- [ ] Pencarian, filter, dan pagination tidak melewati batas akses dan selalu diproses dengan scope server.

## 7. Status Implementasi

Dokumen ini menetapkan rancangan target saja. Perbedaan dengan UI/API yang benar-benar berjalan harus diverifikasi sebelum implementasi. Tidak ada perubahan aplikasi, database, atau API yang diotorisasi oleh dokumen ini.
