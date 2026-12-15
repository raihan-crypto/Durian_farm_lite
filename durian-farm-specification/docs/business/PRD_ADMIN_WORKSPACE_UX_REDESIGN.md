# PRD — Penyederhanaan UX Workspace Admin Durian Farm

- **ID**: `FEAT-ADMIN-WORKSPACE-UX-01`
- **Status**: `DRAFT` — target produk; belum diterapkan atau diverifikasi pada runtime
- **Versi**: 1.3
- **Tanggal**: 2026-12-15
- **Cakupan**: UX/UI web untuk role administrasi (`super_admin` sesuai role yang dirujuk spesifikasi saat ini): navigasi, dashboard, daftar, detail, dan form
- **Design Spec**: [`ADMIN_WORKSPACE_UX_DESIGN_SPEC.md`](../design/ADMIN_WORKSPACE_UX_DESIGN_SPEC.md)
- **Design spec terkait**: [`PRODUCT_DESIGN_SPEC.md`](../design/PRODUCT_DESIGN_SPEC.md), [`WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md`](../design/WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC.md), [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md)
- **PRD terkait**: [`PRD_SISTEM_DURIAN_FARM.md`](./PRD_SISTEM_DURIAN_FARM.md), [`PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md`](./PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md)

> PRD Sidebar/Dashboard Web yang ada berfokus pada Petani dan menyatakan UI `super_admin` di luar cakupannya. Dokumen ini berdiri sebagai rancangan terpisah untuk workspace Admin; tidak mengganti cakupan PRD Petani.

> **Revisi UX Admin 15 Desember 2026:** workspace berbasis tugas. Dashboard memprioritaskan tindak lanjut terverifikasi; daftar membantu menemukan record; detail menjadi tempat memahami relasi dan menjalankan tindakan yang diizinkan. Revisi ini hanya menata UI dan tidak mengubah role, permission, kontrak API, atau aturan bisnis.

## 1. Latar Belakang

Pengguna merasa UI Admin saat ini terlalu padat. Contoh pada halaman daftar Blok memperlihatkan pencarian, kontrol Wilayah, status, serta pilihan tingkat wilayah tampil bersamaan. Ini menambah beban visual sebelum Admin mulai bekerja.

Admin membutuhkan workspace yang mudah dipindai, membuat tugas penting mudah ditemukan, dan menyajikan detail sesuai kebutuhan. Penyederhanaan harus menjaga semua fungsi dan akses yang sah; UI yang lebih sederhana tidak boleh menghilangkan kemampuan administrasi atau mengubah otorisasi.

## 2. Tujuan

- Mengurangi kepadatan informasi dan kontrol yang tampil bersamaan.
- Membantu Admin mengenali tugas prioritas dan membuka modul yang tepat dengan cepat.
- Menyatukan pola navigasi, pencarian, filter, tabel, detail, form, dan feedback.
- Menjaga readability pada desktop dan perangkat layar sempit.
- Memperjelas perpindahan konteks antarwilayah, kebun, pohon, aktivitas, dan panen agar Admin tidak kehilangan hubungan antar-record.
- Menempatkan tindakan berisiko atau jarang dipakai dalam konteks detail yang tepat dengan umpan balik yang jelas.
- Mempertahankan seluruh aturan bisnis, permission, scope data, dan kemampuan yang sudah berjalan.

## 3. Bukan Tujuan

- Mengubah role, permission, otorisasi server, kepemilikan, atau territorial scope.
- Menghapus atau mengganti fungsi bisnis hanya untuk mengurangi elemen visual.
- Mengubah API, database, kontrak sinkronisasi, atau sumber data sebagai bagian dari redesign visual.
- Mengubah pengalaman Petani, mobile, atau landing page pada dokumen ini.
- Mengarang metrik, notifikasi, tugas tertunda, atau data yang tidak tersedia dari sumber resmi.
- Menampilkan semua wilayah katalog nasional sebagai pilihan filter operasional Admin.

## 4. Pengguna dan Prinsip Akses

Target utama adalah pengguna administrasi web yang dirujuk spesifikasi sebagai `super_admin`. Nama role, daftar route, izin tiap tindakan, dan scope data wajib diverifikasi terhadap implementasi sebelum desain diterapkan.

Navigasi, tombol, angka ringkasan, hasil pencarian, filter, detail, dan aksi tulis harus mengikuti permission dan scope server yang berlaku. Menyembunyikan atau menampilkan kontrol di UI bukan pengganti pemeriksaan backend.

## 5. Kebutuhan Produk

| ID | Kebutuhan |
|---|---|
| `FR-AUX-01` | Workspace Admin menggunakan hirarki informasi yang konsisten dan mengelompokkan menu berdasarkan pekerjaan, tanpa membuat route/fungsi baru yang belum ada. |
| `FR-AUX-02` | Sidebar hanya menampilkan tujuan yang tersedia dan boleh diakses role. Setiap tujuan memiliki satu lokasi navigasi yang jelas; grup dapat dibuka/tutup dan halaman aktif mudah dikenali. |
| `FR-AUX-12` | Sidebar Admin menampilkan Dashboard sebagai tautan langsung dan empat grup tugas: **Wilayah & Kebun**, **Pohon & Perawatan**, **Panen**, dan **Administrasi**. Petani dikelompokkan di Administrasi; semua item dicocokkan dengan route dan permission aktual. |
| `FR-AUX-13` | Maksimal satu grup sidebar terbuka pada satu waktu. Navigasi ke route anak membuka grup induknya; Dashboard aktif dengan grup tertutup. Sidebar menampilkan label secara default dan hanya diciutkan atas pilihan pengguna. |
| `FR-AUX-03` | Dashboard menonjolkan tindakan yang perlu perhatian dan ringkasan kecil yang bermakna. Metrik hanya ditampilkan jika sumber datanya tersedia, terdefinisi, dan berada dalam scope Admin. |
| `FR-AUX-04` | Halaman daftar menampilkan pencarian dan satu tombol **Filter** sebagai kontrol utama; filter lanjutan berada dalam panel sampai diminta. |
| `FR-AUX-05` | Filter wilayah Desa/Blok/Kebun mengikuti [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md), termasuk opsi wilayah terpakai saja pada daftar operasional. |
| `FR-AUX-06` | Tabel memprioritaskan kolom inti, pencarian, pagination, status yang relevan, serta aksi yang diizinkan. Kolom tambahan tidak boleh menimbulkan scroll horizontal yang tidak perlu. |
| `FR-AUX-07` | Detail menyajikan informasi berjenjang dengan konteks dan relasi yang jelas. ID hash dan identifier teknis tidak menjadi konten utama UI. |
| `FR-AUX-08` | Aksi utama terlihat konsisten dan aksi jarang/destruktif berada pada area sekunder dengan permission serta konfirmasi sesuai kebijakan. |
| `FR-AUX-09` | Loading, kosong, hasil tidak ditemukan, gagal, sukses, dan akses ditolak memiliki pesan serta tindakan lanjut yang sesuai. Data/isian tidak hilang saat validasi atau request gagal. |
| `FR-AUX-10` | Workspace mendukung keyboard, pembaca layar, kontras memadai, ukuran teks terbaca, dan layout responsif. |
| `FR-AUX-11` | Perubahan visual tidak mengubah perilaku domain, kontrak API, atau akses data. Setiap perubahan implementasi yang ternyata membutuhkan perubahan tersebut mengikuti proses persetujuan/impact analysis terpisah. |
| `FR-AUX-14` | Pada daftar Desa, Kebun, Produk Pertanian, dan Varietas, gunakan satu aksi berlabel **Selengkapnya**/**Lihat selengkapnya** untuk membuka detail. Tempatkan Edit dan Hapus pada halaman detail sesuai cakupan yang disetujui dan permission; jangan tampilkan aksi tersebut langsung pada baris daftar untuk modul-modul ini. |
| `FR-AUX-15` | Setiap ruang kerja gabungan, termasuk Panen, menampilkan tepat satu baris navigasi tab untuk tujuan dalam ruang kerja. Jangan merender tab yang sama sekali lagi di dalam konten halaman aktif. |
| `FR-AUX-16` | Dashboard mengurutkan konten berdasarkan kegunaan untuk tindakan Admin: konteks, tindak lanjut terverifikasi, ringkasan terbatas, lalu aktivitas terbaru bila membantu tindak lanjut. Metrik atau antrean tanpa sumber resmi dan aksi yang jelas tidak ditampilkan. |
| `FR-AUX-17` | Detail record menunjukkan konteks parent/relasi dan histori yang tersedia sebelum tindakan. Navigasi dari parent ke child dan kembali mempertahankan konteks pencarian/filter bila route mendukungnya. |
| `FR-AUX-18` | Aksi berisiko atau jarang digunakan berada dalam konteks detail/area sekunder, menyebut objek dan dampak, meminta konfirmasi sesuai kebijakan, dan menampilkan hasil yang dapat ditindaklanjuti. UI tidak memperluas hak akses. |
| `FR-AUX-19` | Setiap ruang kerja memakai pola konsisten untuk header, pencarian/filter, daftar, detail, form, feedback, dan state responsif. Konsistensi tidak memaksakan tabel atau field yang sama pada domain berbeda. |

## 6. Ukuran Keberhasilan UX

Evaluasi target menggunakan walkthrough tugas Admin yang sudah ada, misalnya membuka daftar operasional, mencari record, menyaring wilayah, memeriksa detail, lalu melakukan aksi yang diizinkan. Kriteria review:

- Admin dapat mengenali lokasi halaman dan aksi utama tanpa membaca seluruh layar.
- Filter lanjutan tidak memenuhi area kerja sebelum diminta.
- Navigasi tidak mengulang item yang menuju tujuan sama.
- Daftar Desa, Kebun, Produk, dan Varietas hanya membuka detail; tindakan Edit/Hapus berada pada detail dan tidak muncul ganda di daftar.
- Ruang kerja Panen memiliki satu baris tab yang aktif sesuai route/section saat ini; tidak ada duplikasi tab sebelum dan sesudah judul konten.
- Data penting tetap terlihat dan label tidak bergantung pada warna saja.
- Pengguna dapat menyelesaikan tugas utama melalui keyboard dan layout layar sempit.
- Tidak ada kebocoran data lintas permission/scope atau klaim metrik dari sumber yang tidak tersedia.
- Untuk tugas yang melintasi relasi (contoh Desa → Blok → Kebun → Pohon), Admin selalu mengenali konteks parent saat membuka detail child.
- Aksi penting menjelaskan record yang terdampak; hasil berhasil/gagal membuat status perubahan jelas tanpa perlu menebak.

Nilai baseline atau target waktu numerik perlu ditentukan setelah walkthrough kondisi saat ini; dokumen ini tidak mengarang angka performa UX.

## 7. Ketergantungan dan Batas Implementasi

Sebelum implementasi, inventarisasi route/menu, permission, komponen UI, sumber angka dashboard, perilaku tabel, dan state request yang benar-benar berjalan. Susun peta kesenjangan runtime terhadap target ini. Gunakan komponen dan design token yang tersedia sebelum menambah pola visual baru.

Penggunaan `modern-web-guidance-plugin` diwajibkan pada audit UX, review rancangan sebelum coding, dan evaluasi hasil implementasi. Rekomendasinya harus disaring terhadap PRD, runtime, permission, keamanan, dan kontrak yang berlaku. Jika plugin tidak tersedia di lingkungan implementasi, hentikan implementasi UI dan laporkan kebutuhan akses; jangan mengklaim sudah memakai plugin.

## 8. Kriteria Penerimaan

- [ ] Navigasi Admin dikelompokkan mengikuti tugas dan hanya memuat route yang benar-benar tersedia serta diizinkan.
- [ ] Dashboard menjadi tautan langsung; menu Admin memakai empat grup tugas yang ditetapkan Design Spec, termasuk Petani di Administrasi.
- [ ] Hanya satu grup dapat terbuka; route aktif membuka grup induk. Sidebar tidak ciut pada kondisi awal.
- [ ] Dashboard tidak dipenuhi kartu metrik yang setara; hanya ringkasan yang mendukung tindakan Admin dan memiliki sumber tepercaya yang ditampilkan.
- [ ] Halaman daftar mempertahankan pencarian sebagai kontrol utama dan menyimpan filter lanjutan dalam satu panel **Filter**.
- [ ] Filter wilayah mengikuti definisi wilayah terpakai dan aturan scope Admin yang telah ditetapkan.
- [ ] Detail dan form menggunakan hirarki visual yang konsisten, feedback jelas, serta menjaga data/isian saat gagal.
- [ ] Layout dapat digunakan pada desktop, tablet, dan mobile web tanpa kontrol penting tertutup atau scroll horizontal halaman yang tidak perlu.
- [ ] Permission, scope akses, dan aturan bisnis tetap sama; UI tidak menjadi satu-satunya kontrol keamanan.
- [ ] Seluruh perbedaan target dengan runtime dicatat sebelum implementasi dimulai.
- [ ] `modern-web-guidance-plugin` digunakan pada audit, review rancangan, dan evaluasi hasil implementasi; jika tidak tersedia, implementasi UI tidak dilanjutkan.

### Target evaluasi tugas

Review desain dan implementasi dengan walkthrough yang mewakili pekerjaan Admin:

1. Menemukan Desa/Blok/Kebun, membuka relasi parent-child, lalu kembali ke daftar dengan filter yang masih sesuai.
2. Menemukan Produk/Varietas, membuka detail, lalu melakukan tindakan yang diizinkan dari halaman detail.
3. Menelusuri Pohon ke kebun asal dan melihat pengukuran/aktivitas atau QR yang relevan.
4. Membuka sesi/hasil panen dan laporan dengan konteks kebun/periode yang benar.
5. Menjalankan tugas Pengguna & Akses atau sistem yang sensitif dengan permission serta konfirmasi yang tepat.

Review mencatat titik kebingungan, aksi berulang, konteks yang hilang, dan pesan error tanpa langkah lanjut. Jangan menetapkan target angka waktu sebelum baseline walkthrough tersedia.
- [ ] Dashboard menampilkan tindak lanjut hanya bila status, sumber data, permission, dan aksi lanjutan telah diverifikasi.
- [ ] Relasi parent/child terlihat pada detail dan perjalanan antarhalaman tidak menghilangkan konteks daftar jika routing mendukungnya.
- [ ] Aksi sensitif menyebut objek/dampaknya, mengikuti konfirmasi yang diwajibkan, dan menampilkan hasil operasi dengan jelas.

## 9. Keputusan yang Perlu Divalidasi

1. Tugas Admin apa yang paling sering dan paling mendesak dalam penggunaan sehari-hari?
2. Metrik dan antrean tindakan mana yang benar-benar tersedia dari API/runtime saat ini?
3. Modul/route Admin mana yang paling padat dan sebaiknya menjadi halaman pilot setelah audit?
4. Breakpoint dan pola tabel responsif apa yang sudah dipakai komponen web saat ini?

Pertanyaan ini tidak menghalangi penyusunan arah visual awal, tetapi jawabannya diperlukan untuk memfinalkan prioritas dashboard dan urutan implementasi.

## 10. Catatan Penggabungan Alur Kerja Admin (Runtime Web)

### 10.1 Prioritas penerapan UX

Terapkan pola berdasarkan dampak terhadap tugas dan risiko kesalahan, bukan dengan mengubah semua halaman sekaligus:

1. **Dashboard dan navigasi:** satu arsitektur sidebar, halaman aktif jelas, dashboard memprioritaskan tindak lanjut yang tersedia.
2. **Daftar dan detail operasional:** pilot pada Desa/Blok/Kebun, lalu terapkan pola yang sesuai pada Produk dan Varietas. Daftar membantu pencarian; detail menjadi konteks tindakan Edit/Hapus yang tersedia.
3. **Pohon, aktivitas, panen, dan QR:** jaga keterlacakan kebun/pohon/sesi dan jelaskan cakupan sebelum aksi massal yang memang tersedia.
4. **Administrasi dan sistem:** rapikan Pengguna & Akses, Audit Log, Log Sinkronisasi, dan Pusat Data Terhapus dengan penekanan pada permission, status, dan konfirmasi.

Urutan ini adalah prioritas UX, bukan instruksi menambah route atau mengubah backend. Audit route, kepadatan UI, permission, dan data runtime sebelum memilih halaman pilot.

### 10.2 Catatan Penggabungan Alur Kerja Admin (Runtime Web)

- **Digabung menjadi satu tujuan kerja:**
  - **Wilayah** (`/villages` & `/blocks`): tab **Desa** dan **Blok** dalam satu ruang kerja wilayah, tetap mempertahankan **Kebun** sebagai tujuan tersendiri.
  - **Pohon** (`/trees` & `/tree-measurements`): tab **Daftar Pohon** dan **Pengukuran Pohon**.
  - **Aktivitas** (`/activities` + route lama `/activities/*`): satu ruang kerja dengan tab **Pemupukan**, **Penyiraman**, **Pemangkasan**, **Penyemprotan**, **Pembungaan**, dan **Perkembangan Buah** (Penyiraman & Pemangkasan memakai `/api/v1/care-activities`, lainnya memakai endpoint domain masing-masing).
  - **Panen** (`/harvest` + `/harvest/seasons` & `/harvest/sessions`): tab **Sesi & Hasil Panen**, **Laporan & Ekspor**, dan **Musim Panen**.
  - **Pengguna & Akses** (`/admin/roles`): tab internal **Penggunaan**, **Organisasi**, **Pengguna**, dan **Role & Permission** via `?section=`.
- **Dipertahankan terpisah:** **Kebun**, **Varietas**, **Produk Pertanian**, **Pusat QR**, **Petani** (profil aktor, terpisah dari akun Pengguna), **Audit Log**, **Log Sinkronisasi**, dan **Pusat Data Terhapus**.
