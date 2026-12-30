# Spesifikasi Label Fisik Pohon

- **Status**: `DRAFT` — keputusan rancangan label dan lembar cetak; pilihan kertas dan packing tanpa jarak belum diterapkan pada template runtime
- **Tanggal**: 2026-12-30
- **Cakupan**: Label/stiker fisik yang ditempelkan pada pohon dan dicetak melalui fitur QR pohon
- **Terkait**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md), [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md)

## Keputusan rancangan

### Bentuk dan susunan

- Ukuran satu label mengikuti kartu ID-1 (ukuran kartu KTP/ATM): **85,60 × 53,98 mm**.
- Orientasi kartu **horizontal/landscape**: sisi 85,60 mm menjadi sisi panjang mendatar.
- QR dan kode singkat disusun sebagai **satu kelompok horizontal yang terpusat** pada kartu: QR di kiri dan kode di kanan.
- QR dominan tetapi tetap proporsional terhadap kartu: sisi QR **40–43 mm** (sekitar 74–80% tinggi kartu). Jangan memperbesar QR sampai menyentuh tepi atau mengorbankan ruang kode.
- Kode singkat sejajar dengan **titik tengah vertikal QR**, bukan di atas atau di bawahnya. Kode cukup besar untuk dibaca, tetapi tidak mendominasi QR.
- Grup QR+kode dipadatkan dan diposisikan tepat di tengah kartu pada kedua sumbu. Gunakan margin kiri-kanan yang seimbang dan jarak QR-ke-kode yang rapat namun jelas; hindari ruang kosong berlebihan.
- Logo Telkom University berada **tepat di pusat QR**, sebagai logo kecil yang ditanam di tengah pola QR. Logo bukan elemen yang dipindahkan ke samping QR.
- Sisakan ruang aman dari tepi kartu dan *quiet zone* QR. Pemadatan dilakukan dengan mengurangi jarak kosong di antara kode dan QR, bukan dengan memangkas quiet zone atau mengecilkan QR sampai sulit dipindai.

Label fisik hanya mencetak:

1. QR code pohon.
2. Kode pohon singkat yang dapat dibaca manusia.

Contoh tata letak (skematis, bukan skala ukuran):

```text
┌────────────────────────────────────────┐
│        ┌────────────┐       A001        │
│        │            │                   │
│        │     QR     │                   │
│        │   [logo]   │                   │
│        │            │                   │
│        └────────────┘                   │
└────────────────────────────────────────┘
       kartu ID-1, orientasi horizontal
```

Tidak ada nama varietas, nama pohon, nama kebun, umur/tanggal tanam, status, URL, atau token QR tercetak sebagai teks pada label.

## Format kode singkat

Format label adalah `[AWALAN_KEBUN][NOMOR_URUT_POHON]`.

- Awalan huruf ditentukan petani secara personal untuk **setiap kebun**. Contoh: kebun pertama dapat memakai `A`, kebun lain milik petani yang sama dapat memakai `B`.
- Awalan dapat sama pada kebun yang berbeda, termasuk kebun milik petani yang berbeda. Contohnya, `A003` boleh muncul pada dua kebun berbeda.
- Awalan hanya label tampilan. Sistem tidak boleh menganggap awalan atau gabungan awalan+nomor sebagai identitas unik pohon.
- `001` adalah nomor urut pohon di dalam kebun tersebut.
- Contoh: `A001`, `A002`, `B023`, dan seterusnya.
- Angka tersebut adalah **nomor urut pohon**, bukan umur pohon. Umur/tanggal tanam tetap merupakan data pohon dan tidak dicetak pada label.
- Petani dapat mengubah awalan pada pengaturan/detail kebun. Perubahan berlaku untuk kode singkat yang ditampilkan/dicetak bagi pohon di kebun tersebut; perubahan ini tidak mengubah identitas, relasi, atau riwayat pohon.
- Kode singkat adalah teks bantu identifikasi pada label, bukan primary key, foreign key, unique key global, atau token QR. Pencarian kode singkat saja tidak boleh memilih record secara ambigu; tindakan terhadap pohon harus memakai ID internal atau token QR.
- QR tetap menggunakan token publik unik yang ditautkan ke record pohon. Pemindaian QR membuka informasi pohon yang diizinkan untuk publik.

> **Catatan penamaan:** Frasa awal “nomor umur pohon” ditafsirkan sebagai nomor urut pohon karena contoh `001`, `002` adalah urutan, bukan satuan umur. Umur pohon tetap disimpan terpisah.

## Aturan visual dan cetak

- Ukuran halaman/label tunggal pada hasil cetak harus 85,60 × 53,98 mm; gunakan satuan fisik `mm` pada aturan print dan jangan mengandalkan ukuran piksel layar.
- QR berada di kiri dan kode singkat di kanan. Keduanya sejajar pada sumbu tengah vertikal yang sama.
- Ukuran QR **40–43 mm persegi** pada kartu ID-1, termasuk quiet zone yang dibutuhkan oleh generator. Jaga jarak aman dari tepi kartu. Jangan mengecilkan QR untuk menambah ornamen.
- Kode singkat ditempatkan di kanan QR dengan tinggi visual sekitar **7–10 mm** sebagai sasaran awal; sesuaikan agar terbaca pada cetakan nyata dan tidak lebih dominan daripada QR. Gunakan jarak horizontal QR-ke-kode sekitar **3–5 mm**.
- Sisakan margin kartu sekitar **5–7 mm** bila komposisi muat. Prioritaskan margin aman, quiet zone utuh, keterbacaan kode, dan grup yang padat seimbang; jangan menambah ruang kosong dekoratif.
- Sisakan quiet zone putih sekurangnya empat modul QR di semua sisi; quiet zone merupakan bagian QR, bukan margin yang boleh dipangkas.
- Gunakan logo resmi Telkom University yang disediakan/diotorisasi proyek. Pertahankan proporsi logo dan letakkan tepat di pusat QR. Jangan menggambar ulang, memodifikasi warna/merek, atau mengambil logo dari sumber yang tidak disetujui.
- Logo harus kecil (sasaran awal maksimum **15% dari lebar area QR**) dan memiliki latar putih bersih bila diperlukan agar bentuknya terlihat. Jangan menutup finder pattern, timing pattern, atau quiet zone. Jika logo tidak muat tanpa mengganggu area tersebut, kecilkan logo atau hilangkan logo dari QR sebelum mengurangi kemampuan pemindaian.
- Gunakan koreksi kesalahan QR tingkat **H** bila generator yang sudah dipakai mendukungnya. Tingkat koreksi H bukan jaminan bahwa QR yang tertutup tetap dapat dipindai; hasil akhir wajib diuji dengan kamera ponsel dari cetakan fisik.
- Pertahankan kontras hitam/gelap pada QR dan putih pada latarnya. Hindari tekstur, transparansi, bayangan, atau warna merek pada modul QR.
- Kode singkat dicetak dengan huruf tebal yang jelas dan kontras tinggi. Ukuran akhir harus tetap terbaca pada kartu fisik; jangan menggunakan teks dekoratif atau font tipis.
- Hindari elemen dekoratif, metadata, bingkai tebal yang mengambil ruang, atau teks lain yang membuat kelompok kode+QR sesak.
- Lembar cetak dapat memuat banyak label, tetapi setiap label individual mengikuti isi yang sama: QR dan kode singkat.
- Terapkan aturan ini pada semua keluaran yang dimaksudkan untuk menjadi label fisik, termasuk cetak massal maupun label satu pohon.
- Preview QR untuk administrasi boleh menyertakan metadata di antarmuka layar, tetapi metadata tersebut tidak ikut dicetak pada label fisik.

### Konsistensi preview web dan mobile

- Preview desktop dan mobile memakai **komposisi label fisik yang sama**: kartu ID-1 landscape, QR di kiri, kode di kanan, satu grup padat dan terpusat. Responsivitas tidak mengubah isi atau orientasi label.
- Pada viewport mobile, kartu tetap menampilkan rasio fisik landscape 85,60:53,98 dan tidak boleh ditumpuk menjadi QR di atas kode, dipotong, atau dipaksa memenuhi lebar dengan merusak proporsi. Bila ruang tidak cukup, pratinjau boleh digulir horizontal atau dibuka dalam tampilan pratinjau yang lebih besar.
- Kontrol halaman mobile boleh tersusun vertikal, tetapi kartu label dan setiap kartu pada lembar cetak tetap landscape. Semua label pada lembar mengikuti ukuran dan susunan yang sama dengan preview utama.
- Perubahan harus diterapkan pada preview utama, setiap label di lembar cetak, jalur cetak satu pohon, cetak massal Admin, dan cetak per kebun Petani. Tidak boleh ada template mobile lama yang masih menampilkan kode di atas QR.

### Perilaku lembar cetak

- Cetak massal menyusun beberapa kartu ID-1 pada kertas printer tanpa mengubah rasio, orientasi, atau komposisi masing-masing label.
- Setiap kartu dicetak utuh pada skala 100% bila pengaturan printer memungkinkan. Jika browser/printer melakukan *fit to page*, ukuran aktual tetap perlu diverifikasi dengan penggaris sebelum produksi label banyak.
- CSS/komponen layar tidak boleh menjadi satu-satunya acuan dimensi. Mode cetak harus menetapkan ukuran halaman/slot fisik dan mencegah pemisahan satu label ke dua halaman.
- Preview layar mempertahankan komposisi tengah, namun skala visual preview boleh berbeda dari ukuran fisik.

### Ukuran kertas, orientasi, dan packing

- Sebelum membuka dialog cetak, sediakan pilihan ukuran kertas **A3**, **A3+**, **A4**, dan **A5**. Pilihan ini berlaku konsisten untuk cetak satu pohon, cetak massal Admin, dan cetak per kebun Petani.
- Dimensi kertas standar untuk perhitungan tata letak:

  | Pilihan | Dimensi nominal (mm) | Orientasi awal yang memuat label terbanyak* | Kapasitas teoretis tanpa margin* |
  | --- | ---: | --- | ---: |
  | A3 | 297 × 420 | Potret | 21 (3 × 7) |
  | A3+ / Super A3 | 329 × 483 | Lanskap | 30 (5 × 6) |
  | A4 | 210 × 297 | Potret | 10 (2 × 5) |
  | A5 | 148 × 210 | Lanskap | 4 (2 × 2) |

  `*` Kapasitas adalah hitungan geometris kartu **85,60 × 53,98 mm**, sebelum margin aman/area non-cetak printer. A3+ tidak seragam pada semua produsen; gunakan **329 × 483 mm** sebagai ukuran pilihan A3+ bawaan aplikasi dan sediakan catatan agar pengguna mencocokkan ukuran A3+ yang didukung driver printer. Jika ukuran printer berbeda, pengguna harus memilih ukuran kertas khusus yang cocok pada driver sebelum mencetak.
- Label tetap berorientasi landscape pada semua ukuran lembar. Sistem memilih orientasi halaman yang memuat label terbanyak, menghitung jumlah kolom/baris dari ukuran kertas dan area cetak, lalu menampilkan orientasi serta kapasitas aktual di preview. Jika dua orientasi memberi kapasitas sama, pilih orientasi potret sebagai tie-breaker.
- **Jarak antarlabel adalah 0 mm**: kartu disusun rapat, tepi kartu berbagi batas potong, dan tidak ada gutter, padding antar-slot, atau celah putih tambahan. Jangan mengecilkan kartu untuk menambah jarak atau memasukkan label melebihi area cetak.
- Batas potong menggunakan **satu garis bantu tipis bersama** pada pertemuan dua kartu (sasaran `0,2 mm`, abu-abu netral, boleh putus-putus). Jangan menggambar dua border tebal yang bertumpuk pada batas yang sama. Garis bantu tidak boleh mengubah ukuran kartu, menutup QR, atau mengurangi quiet zone.
- Margin tepi lembar dibedakan dari jarak antarlabel. Minta margin cetak nol bila printer mendukung *borderless*; jika tidak, gunakan area cetak aman printer, pertahankan skala label 100%, dan hitung ulang kapasitas tanpa membuat celah di antara label. Jangan mengklaim cetak sampai tepi jika printer memiliki area non-cetak.
- Isi halaman dari kiri ke kanan lalu atas ke bawah. Sisa halaman terakhir boleh berisi slot label yang belum terisi; jangan membuat kartu kosong, menggandakan label, atau menggeser kartu agar terbagi rata. Halaman berikutnya dimulai pada awal area cetak.
- Preview harus menyebutkan pilihan kertas, orientasi halaman, ukuran label, jumlah label per halaman, total label, dan jumlah halaman. Perubahan pilihan kertas harus memperbarui preview sebelum dialog cetak dibuka.
- Instruksi pada dialog cetak: pilih ukuran kertas dan orientasi yang sama dengan preview, skala **100% / ukuran sebenarnya**, matikan header/footer browser, dan hindari opsi **Fit to page / Sesuaikan ke halaman**. Bila driver tidak mendukung ukuran terpilih atau *borderless*, tampilkan pengingat untuk memeriksa ukuran hasil cetak sebelum mencetak banyak lembar.
- Kertas dan packing tidak mengubah isi kartu, kode label, token QR, scope akses, maupun urutan sumber data. Pohon yang boleh dicetak tetap mengikuti konteks dan izin fitur asal.

## Batas identitas dan keunikan

- Token QR mengidentifikasi pohon secara unik saat dipindai.
- Kode singkat membantu petani mengenali label secara manual; kode singkat tidak menggantikan token atau ID internal.
- Awalan tidak diwajibkan unik antar kebun. Tidak boleh ada validasi atau constraint database global yang menolak awalan sama atau kode label sama pada kebun berbeda.
- Nomor urut pohon dialokasikan dalam lingkup kebunnya dan tidak boleh dipakai ulang pada kebun yang sama setelah pohon dihapus. Gabungan kode label hanya diharapkan membedakan pohon dalam satu kebun, bukan menjadi kunci global lintas kebun.
- Perubahan varietas atau umur tidak mengubah label. Perubahan awalan kebun memperbarui teks label saja. Jika awalan diubah setelah label dicetak, tampilkan konfirmasi bahwa label lama akan memuat teks yang sudah tidak berlaku dan sarankan cetak ulang; QR lama tetap mengarah ke pohon yang sama.
- Pemindahan pohon ke kebun lain dapat mengubah awalan/nomor urut yang ditampilkan sesuai kebun tujuan, tetapi tidak mengubah token QR atau ID internal pohon.

## Perbedaan dari runtime saat ini

Template cetak web saat ini mencetak nama kebun, nama pohon, varietas bila ada, serta kode identifikasi pohon. Spesifikasi ini mengusulkan perubahan isi **label fisik** menjadi QR dan kode singkat saja. Ini adalah rancangan target dan tidak menyatakan bahwa template/runtime sudah berubah.

## Kriteria penerimaan

- [ ] Setiap label fisik hanya menampilkan QR dan kode singkat pohon.
- [ ] Ukuran satu label adalah 85,60 × 53,98 mm dengan sisi panjang mendatar.
- [ ] QR berada di kiri dan kode singkat di kanan, sejajar pada titik tengah vertikal.
- [ ] QR berukuran 40–43 mm persegi, quiet zone utuh, dan memiliki jarak aman dari tepi kartu.
- [ ] Kode singkat terbaca tanpa mendominasi QR; grup horizontal padat, seimbang, dan terpusat pada kedua sumbu.
- [ ] Logo Telkom University tampil tepat di tengah QR, proporsional, dan tidak menutup finder pattern maupun quiet zone.
- [ ] QR dengan logo dapat dipindai dari hasil cetak oleh kamera ponsel dan membuka record pohon yang tepat.
- [ ] Quiet zone QR tetap utuh dan ukuran kartu fisik tetap benar setelah dicetak.
- [ ] Awalan kode dapat diatur secara personal untuk setiap kebun oleh petani.
- [ ] Awalan dan kode label yang sama di kebun berbeda diperbolehkan serta tidak menyebabkan konflik identitas atau crash.
- [ ] Kode label tidak menjadi primary key, foreign key, unique key global, atau satu-satunya dasar pencarian/pembaruan pohon.
- [ ] Contoh kode mengikuti pola seperti `A001` atau `B023`; awalan menunjukkan pilihan kebun dan angka menunjukkan nomor urut pohon dalam kebun.
- [ ] Mengubah awalan kebun hanya memperbarui teks kode label dan tidak mengubah ID internal, relasi, riwayat, atau token QR pohon.
- [ ] Varietas dan umur/tanggal tanam tidak dicetak.
- [ ] URL dan token QR tidak dicetak sebagai teks.
- [ ] QR pada label dapat dipindai dan mengarah ke record pohon yang benar.
- [ ] Cetak massal dan cetak satu pohon memakai format label yang sama.
- [ ] Preview desktop, preview mobile, lembar cetak, cetak satu pohon, dan cetak massal memakai komposisi landscape horizontal yang sama; pada mobile label tidak ditumpuk atau terpotong.
- [ ] Pengguna dapat memilih kertas A3, A3+, A4, atau A5 pada semua jalur cetak label fisik.
- [ ] Preview memperlihatkan orientasi halaman, jumlah label per halaman, jumlah total halaman, dan ukuran kartu fisik sebelum dialog cetak.
- [ ] Orientasi halaman awal otomatis memaksimalkan jumlah kartu landscape tanpa mengubah skala kartu.
- [ ] Jarak antarlabel adalah 0 mm; tidak ada gutter atau padding yang menambahkan celah di antara kartu.
- [ ] Garis potong adalah satu garis bantu tipis bersama dan tidak membentuk border ganda tebal di antara label.
- [ ] Layout menggunakan area cetak aman printer jika tidak mendukung borderless; label tetap berukuran 85,60 × 53,98 mm dan kapasitas dihitung ulang tanpa mengecilkan kartu.
- [ ] Ukuran A3+ bawaan adalah 329 × 483 mm; variasi ukuran driver printer dijelaskan agar pengguna dapat memilih ukuran khusus yang cocok.
- [ ] Preview dan instruksi cetak menjaga skala 100%, ukuran kertas yang sama dengan preview, serta menonaktifkan header/footer browser.
- [ ] UI preview/admin tetap dapat menampilkan metadata di layar tanpa memasukkannya ke hasil label fisik.

## Catatan implementasi sementara

- **Awalan personal per kebun**: `gardens.label_code` (1–8 huruf, dinormalisasi huruf besar) dapat diisi/diubah oleh Petani dan Admin tanpa batasan unik global (indeks unik `uq_gardens_label_code` dicabut melalui migrasi `2026_12_30_000001_allow_duplicate_garden_label_codes`). UI edit kebun menampilkan konfirmasi cetak ulang bila awalan diubah pada kebun yang sudah memiliki pohon.
- **Tata letak kartu & QR**: Template cetak tunggal & massal (`durian-farm-web/src/utils/qrPrintSheet.ts`), pengaturan kertas (`QrPaperSettings.tsx`), preview modal (`QrCodeModal.tsx`), preview cetak kebun Petani (`PetaniGardenDashboard.tsx`), pusat QR Admin (`QrCodesPage.tsx`), serta modal Admin Filament (`qr-modal.blade.php`) memakai kartu ID-1 landscape **85,60 × 53,98 mm** dengan satu kelompok horizontal terpusat: **QR `42 × 42 mm` di kiri**, jarak **4 mm**, dan **kode singkat di kanan** rata tengah vertikal (`10,5 mm` / tinggi visual ~`7,6 mm`, diperkecil proporsional hanya untuk awalan panjang agar tetap satu baris). Lembar cetak web mendukung pilihan kertas **A3**, **A3+ (329 × 483 mm)**, **A4**, dan **A5**, pemilihan orientasi otomatis (Potret sebagai tie-breaker), jarak antarlabel **0 mm** dengan garis potong tipis bersama (`0,2 mm` putus-putus), serta pilihan mode tepi (`Margin aman printer 5 mm` bawaan atau `Tanpa tepi / Borderless 0 mm`). Preview mobile menjaga orientasi landscape melalui container scroll horizontal (`qr-physical-label-scroll` / `sheet-scroll`), dengan `ErrorCorrectionLevel::High` dan quiet zone **4 modul** di semua sisi (`TreeQrCodeService.php`). Uji pindai cetakan fisik berskala 100% dari printer dengan kamera ponsel tetap perlu dilakukan sebelum produksi label massal.
- **Aset logo Telkom University**: Logo resmi tersedia di `durian-farm-api/resources/assets/telkom-university-logo.png` (dikonfigurasi lewat `config('durian.qr_label.logo_path')`). `TreeQrCodeService` memotong ruang kosong transparan di tepi tanpa mengubah proporsi maupun warna merek, menanamkannya tepat di pusat QR pada keluaran SVG dan PNG (`<= 15%` lebar dan `<= 22%` tinggi area QR di dalam kotak latar putih solid persegi), serta hasil QR terverifikasi dapat didekode oleh `CoreImage CIDetector`. Uji pindai kamera ponsel terhadap cetakan fisik printer berskala 100% masih perlu dilakukan saat mencetak kartu produksi.
