# Spesifikasi Label Fisik Pohon

- **Status**: `DRAFT` — arah modul QR tebal untuk label outdoor dan tata letak lembar cetak perlu diuji pada cetakan fisik; belum menjadi persetujuan desain final
- **Tanggal**: 2026-12-30
- **Cakupan**: Label/stiker fisik yang ditempelkan pada pohon dan dicetak melalui fitur QR pohon
- **Terkait**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md), [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md)

## Keputusan rancangan

### Bentuk dan susunan

- Ukuran satu label mengikuti kartu ID-1 (ukuran kartu KTP/ATM): **85,60 × 53,98 mm**.
- Orientasi kartu **horizontal/landscape**: sisi 85,60 mm menjadi sisi panjang mendatar.
- QR dan kode singkat disusun sebagai **satu kelompok horizontal yang terpusat** pada kartu: QR di kiri dan kode di kanan. Teks kode dicetak dalam dua baris: awalan huruf di atas dan nomor dua digit di bawah, sesuai contoh pengguna.
- QR dominan tetapi tetap proporsional terhadap kartu: sisi QR **40–43 mm** (sekitar 74–80% tinggi kartu). Jangan memperbesar QR sampai menyentuh tepi atau mengorbankan ruang kode.
- **Perubahan yang sedang dirancang adalah ketebalan/ukuran visual modul hitam QR, bukan memperbesar keseluruhan bidang QR.** Dimensi bidang QR pada kartu tetap 40–43 mm sampai ada keputusan desain lain.
- Modul data diarahkan terlihat lebih besar dan tebal seperti referensi visual QR sederhana yang dikirim pengguna: bentuk persegi dengan sudut sedikit membulat, bidang hitam padat, dan kisi QR tetap jelas. Referensi hanya menunjukkan arah ketebalan modul; jangan menyalin aset stok atau komposisi persisnya.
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
│        ┌────────────┐        P          │
│        │            │       07          │
│        │     QR     │                   │
│        │   [logo]   │                   │
│        │            │                   │
│        └────────────┘                   │
└────────────────────────────────────────┘
       kartu ID-1, orientasi horizontal
```

Tidak ada nama varietas, nama pohon, nama kebun, umur/tanggal tanam, status, URL, atau token QR tercetak sebagai teks pada label.

## Format kode singkat

Format nilai lengkap adalah `[AWALAN_KEBUN][NOMOR_URUT_2_DIGIT]`, tanpa spasi atau pemisah. Contoh nilai lengkap: `V55`, `VV55`, `VVV55`, dan `P07`.

- Awalan huruf ditentukan petani secara personal untuk **setiap kebun**, berisi **1–3 huruf alfabet**, dan dinormalisasi menjadi kapital.
- Nomor urut selalu **tepat 2 digit**, dimulai `01` dan berakhir `99` pada setiap kebun. Format ini mendukung sampai 99 pohon per kebun sesuai asumsi produk saat ini.
- **Tata letak cetak mengikuti gambar contoh:** awalan ditampilkan pada baris atas, nomor dua digit pada baris bawah, di sisi kanan QR. Contoh nilai `VVV55` ditata sebagai:

  ```text
  VVV
   55
  ```

- Kedua baris diratakan ke tengah area teks. Nomor dua digit menjadi penekanan visual utama seperti contoh; awalan tetap besar dan tebal. Awalan 1, 2, dan 3 huruf wajib utuh dalam satu baris; ukuran awalan boleh disesuaikan sedikit untuk tiga huruf agar tidak terpotong atau membungkus.
- QR di kiri dan blok teks dua baris di kanan bersama-sama tetap terpusat pada kedua sumbu kartu. Jangan menumpuk kode di atas atau di bawah QR.
- Awalan dan nomor yang sama boleh muncul pada kebun lain, termasuk kebun milik petani yang berbeda. Keunikan kombinasi hanya dijaga dalam satu kebun.
- Awalan hanya label tampilan. Kode lengkap bukan primary key, foreign key, unique key global, atau token QR. Tindakan terhadap pohon tetap menggunakan ID internal atau token QR.
- Petani dapat mengubah awalan pada pengaturan/detail kebun. Perubahan memperbarui teks kode label saja dan tidak mengubah identitas, relasi, atau riwayat pohon.
- Angka adalah **nomor urut pohon**, bukan umur pohon. Umur/tanggal tanam tetap merupakan data pohon dan tidak dicetak pada label.
- QR tetap menggunakan token publik unik yang ditautkan ke record pohon. Pemindaian QR membuka informasi pohon yang diizinkan untuk publik.

> **Catatan tampilan:** Awalan dan nomor ditampilkan dalam dua baris hanya untuk keterbacaan. Nilai kode tetap gabungan tanpa spasi/newline, misalnya `VVV55`.

## Aturan visual dan cetak

- Ukuran halaman/label tunggal pada hasil cetak harus 85,60 × 53,98 mm; gunakan satuan fisik `mm` pada aturan print dan jangan mengandalkan ukuran piksel layar.
- QR berada di kiri dan kode singkat di kanan. Keduanya sejajar pada sumbu tengah vertikal yang sama.
- Ukuran QR **40–43 mm persegi** pada kartu ID-1, termasuk quiet zone yang dibutuhkan oleh generator. Jaga jarak aman dari tepi kartu. Jangan mengecilkan QR untuk menambah ornamen.
- Untuk gaya modul tebal, render setiap modul hitam di dalam batas sel/kisi aslinya dengan *fill ratio* awal **90–94% dari pitch modul**, sudut sedikit membulat (sasaran radius **15–25% dari pitch**), dan kontras hitam/putih tinggi. Angka ini adalah parameter awal DRAFT untuk uji cetak, bukan desain yang sudah disetujui.
- Ketebalan hanya boleh berasal dari bentuk render di dalam sel yang memang bernilai hitam. **Dilarang melakukan dilation/pelebaran matriks QR, menggeser modul, mengisi sel putih, menghapus sel hitam, atau menyatukan sel yang seharusnya putih**, karena hal itu mengubah pola data dan dapat membuat QR gagal dipindai.
- Pertahankan tiga *finder patterns* pada sudut dengan bentuk persegi dan kontras yang tegas. Jangan membuat modul bulat/tebal menutup atau mengubah finder pattern, alignment pattern, timing pattern, maupun zona kosong QR.
- Bidang QR boleh tampak lebih padat dan tebal tanpa membesarkan seluruh QR. Jika modul masih terlalu kecil karena pola terlalu padat, evaluasi versi QR yang lebih rendah dengan payload publik yang ringkas; jangan mengurangi keamanan token atau mengubah tujuan scan.
- Blok kode ditempatkan di kanan QR dengan jarak horizontal sekitar **3–5 mm**. Cetak awalan 1–3 huruf pada baris atas dan nomor 2 digit pada baris bawah, keduanya rata tengah. Gunakan huruf tebal berkontras tinggi; nomor sedikit lebih dominan sesuai contoh. Ukuran awalan tiga huruf boleh diturunkan seperlunya, tetapi teks tetap satu baris dan terbaca pada cetakan nyata.
- Sisakan margin kartu sekitar **5–7 mm** bila komposisi muat. Prioritaskan margin aman, quiet zone utuh, keterbacaan kode, dan grup yang padat seimbang; jangan menambah ruang kosong dekoratif.
- Sisakan quiet zone putih sekurangnya empat modul QR di semua sisi; quiet zone merupakan bagian QR, bukan margin yang boleh dipangkas.
- Pertahankan quiet zone sekurangnya **4 modul penuh** di semua sisi setelah styling. Jangan memakai batas kartu atau garis potong sebagai pengganti quiet zone.
- Gunakan logo resmi Telkom University yang disediakan/diotorisasi proyek. Pertahankan proporsi logo dan letakkan tepat di pusat QR. Jangan menggambar ulang, memodifikasi warna/merek, atau mengambil logo dari sumber yang tidak disetujui.
- Logo harus kecil (sasaran awal maksimum **15% dari lebar area QR**) dan memiliki latar putih bersih bila diperlukan agar bentuknya terlihat. Jangan menutup finder pattern, timing pattern, atau quiet zone. Jika logo tidak muat tanpa mengganggu area tersebut, kecilkan logo atau hilangkan logo dari QR sebelum mengurangi kemampuan pemindaian.
- Gunakan koreksi kesalahan QR tingkat **H** bila generator yang sudah dipakai mendukungnya. Tingkat koreksi H bukan jaminan bahwa QR yang tertutup tetap dapat dipindai; hasil akhir wajib diuji dengan kamera ponsel dari cetakan fisik.
- Pertahankan koreksi kesalahan tingkat **H** selama logo Telkom University berada di pusat QR. Jangan menurunkan tingkat koreksi hanya untuk memperoleh modul lebih besar; optimalkan kepadatan payload terlebih dahulu dan ukur dampaknya terhadap jumlah modul.
- Pertahankan kontras hitam/gelap pada QR dan putih pada latarnya. Hindari tekstur, transparansi, bayangan, atau warna merek pada modul QR.
- Kode singkat dicetak dengan huruf tebal yang jelas dan kontras tinggi. Ukuran akhir harus tetap terbaca pada kartu fisik; jangan menggunakan teks dekoratif atau font tipis.
- Hindari elemen dekoratif, metadata, bingkai tebal yang mengambil ruang, atau teks lain yang membuat kelompok kode+QR sesak.
- Lembar cetak dapat memuat banyak label, tetapi setiap label individual mengikuti isi yang sama: QR dan kode singkat.
- Untuk penggunaan outdoor, evaluasi QR pada hasil cetak nyata setelah terkena kondisi cahaya terang/redup dan simulasi abrasi ringan. Ketebalan visual tidak menggantikan tinta, bahan label, laminasi, atau perlindungan UV yang sesuai; spesifikasi material luar ruang perlu diputuskan terpisah.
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
- [ ] Perubahan visual membuat modul QR tampak lebih tebal/padat seperti arah referensi pengguna, tanpa mengubah ukuran keseluruhan bidang QR 40–43 mm.
- [ ] Modul hitam hanya dirender lebih tebal di dalam sel hitam asli; matriks/data QR tidak diubah oleh pelebaran, pengisian, penghapusan, atau pergeseran sel.
- [ ] Finder pattern, alignment/timing pattern, dan quiet zone tetap jelas; quiet zone minimal empat modul di seluruh sisi.
- [ ] Parameter fill ratio dan radius sudut dicatat pada implementasi serta diuji pada ukuran fisik 100%; nilai awal DRAFT adalah fill ratio 90–94% dan radius 15–25% pitch.
- [ ] QR memakai payload publik paling ringkas yang tetap menuju pohon yang benar; token acak/unik, keamanan token, endpoint, dan whitelist data publik tidak dikurangi atau dilemahkan demi mengurangi kepadatan.
- [ ] Dengan logo di tengah, koreksi kesalahan tingkat H dipertahankan; QR final diuji dari hasil cetak memakai kamera ponsel.
- [ ] Uji keterbacaan dilakukan pada hasil cetak baru dan simulasi abrasi ringan/cahaya outdoor; kegagalan scan tidak ditutupi hanya dengan membesarkan logo atau mengubah pola QR.
- [ ] Ketahanan air/UV dan pilihan bahan label dicatat sebagai dependensi produksi terpisah; styling modul saja tidak dinyatakan menjamin ketahanan outdoor.
- [ ] Kode singkat memakai awalan kebun 1–3 huruf kapital dan nomor urut tepat 2 digit (`01–99`), tanpa digit ketiga.
- [ ] Tata letak kode mengikuti contoh: awalan pada baris atas, nomor dua digit pada baris bawah, di sisi kanan QR.
- [ ] Awalan 1, 2, dan 3 huruf tetap muat pada satu baris; tidak terpotong, bertumpuk, atau membuat nomor turun ke baris ketiga.
- [ ] Kedua baris teks rata tengah dan terbaca pada ukuran cetak sebenarnya; kelompok QR+kode tetap rapat, seimbang, serta terpusat pada kartu.
- [ ] Logo Telkom University tampil tepat di tengah QR, proporsional, dan tidak menutup finder pattern maupun quiet zone.
- [ ] QR dengan logo dapat dipindai dari hasil cetak oleh kamera ponsel dan membuka record pohon yang tepat.
- [ ] Quiet zone QR tetap utuh dan ukuran kartu fisik tetap benar setelah dicetak.
- [ ] Awalan kode dapat diatur secara personal untuk setiap kebun oleh petani.
- [ ] Awalan dan kode label yang sama di kebun berbeda diperbolehkan serta tidak menyebabkan konflik identitas atau crash.
- [ ] Kode label tidak menjadi primary key, foreign key, unique key global, atau satu-satunya dasar pencarian/pembaruan pohon.
- [ ] Contoh kode mengikuti pola `V55`, `VV55`, `VVV55`, atau `P07`; awalan 1–3 huruf menunjukkan label kebun dan angka dua digit menunjukkan nomor urut pohon.
- [ ] Nomor urut `01–99` unik dalam satu kebun; awalan dan kode sama pada kebun berbeda diperbolehkan.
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

- **Awalan personal per kebun & nomor 2 digit**: `GardenRequest`, Filament `GardenResource`, `CompleteGardenModal.tsx`, `GardenDetailPage.tsx`, dan `PetaniGardenDashboard.tsx` membatasi awalan kebun **1–3 huruf alfabet** kapital (`^[A-Za-z]{1,3}$`, boleh sama antar kebun). `TreeIdentityNumberService::formatPrintLabelCode()` memformat `[AWALAN_KEBUN][NOMOR_URUT_2_DIGIT]` (`01–99`, misalnya `V55`, `VV55`, `VVV55`, `P07`) dan mengembalikan `null` jika urutan kebun melebihi `99` tanpa mencetak digit ketiga atau memecah sinkronisasi.
- **Tata letak kartu & QR**: Template cetak tunggal & massal (`durian-farm-web/src/utils/qrPrintSheet.ts`), komponen preview bersama (`QrPaperSettings.tsx` / `QrPhysicalLabelPreview`), modal QR (`QrCodeModal.tsx`), preview cetak kebun Petani (`PetaniGardenDashboard.tsx`), pusat QR Admin (`QrCodesPage.tsx`), serta modal Admin Filament (`qr-modal.blade.php`) memakai kartu ID-1 landscape **85,60 × 53,98 mm** dengan satu kelompok horizontal terpusat: **QR `43 × 43 mm` di kiri**, jarak kontainer **1,2 mm** (tetap menjaga *quiet zone* internal 4 modul penuh ≈ **4,7 mm** jarak visual dari modul hitam ke teks), dan **kode dua baris rata tengah di kanan** (`label-code-prefix` 1–3 huruf satu baris penuh di atas `11,5 / 10,2 / 8,4 mm`, `label-code-num` 2 digit dominan `15,6 mm` di bawah; `textContent` gabungan tanpa spasi/baris baru). Lembar cetak web mendukung pilihan kertas **A3**, **A3+ (329 × 483 mm)**, **A4**, dan **A5**, pemilihan orientasi otomatis (Potret sebagai tie-breaker), jarak antarlabel **0 mm** dengan garis potong tipis bersama (`0,2 mm` putus-putus), serta pilihan mode tepi (`Margin aman printer 5 mm` bawaan atau `Tanpa tepi / Borderless 0 mm`). `preOpenQrPrintWindow()` dan `ErrorBoundary` menjaga pembukaan tab cetak asinkron per kebun/massal tetap aman. Preview mobile menjaga orientasi landscape melalui container scroll horizontal (`qr-physical-label-scroll` / `sheet-scroll`), dengan `ErrorCorrectionLevel::High` dan quiet zone **4 modul** di semua sisi (`TreeQrCodeService.php`). Uji pindai cetakan fisik berskala 100% dari printer serta ketahanan material outdoor masih perlu dilakukan sebelum produksi label massal.
- **Modul QR tebal untuk outdoor (rancangan DRAFT — diterapkan untuk uji cetak)**: `TreeQrCodeService` merender modul data/ECC dengan parameter awal DRAFT (`MODULE_FILL_RATIO = 0.94`, `MODULE_CORNER_RADIUS_RATIO = 0.20`) dan sambungan ortogonal sesama sel hitam secara ketat di dalam batas sel asli (tanpa dilasi/pengisian sel putih), sementara finder pattern (`7×7`), timing pattern, dan alignment pattern dipertahankan persegi tajam (`100%`) bersama `ErrorCorrectionLevel::High` dan quiet zone **4 modul** (`durian:qr_image:v5`). Keluaran PNG dan hasil render SVG Chromium lolos dekode `CoreImage CIDetector` (20/20 PNG dan 2/2 kartu SVG), namun tetap berstatus DRAFT sampai lulus uji pindai kamera ponsel pada cetakan fisik skala 100% serta evaluasi bahan label outdoor.
- **Aset logo Telkom University**: Logo resmi tersedia di `durian-farm-api/resources/assets/telkom-university-logo.png` (dikonfigurasi lewat `config('durian.qr_label.logo_path')`). `TreeQrCodeService` memotong ruang kosong transparan di tepi tanpa mengubah proporsi maupun warna merek, menanamkannya tepat di pusat QR pada keluaran SVG dan PNG (`<= 15%` lebar dan `<= 22%` tinggi area QR di dalam kotak latar putih solid persegi), serta hasil QR terverifikasi dapat didekode oleh `CoreImage CIDetector`. Uji pindai kamera ponsel terhadap cetakan fisik printer berskala 100% masih perlu dilakukan saat mencetak kartu produksi.
