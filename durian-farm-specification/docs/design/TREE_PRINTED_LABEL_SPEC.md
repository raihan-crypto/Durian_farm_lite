# Spesifikasi Label Fisik Pohon

- **Status**: `DRAFT` — keputusan rancangan label; belum diterapkan pada template cetak runtime
- **Tanggal**: 2026-12-15
- **Cakupan**: Label/stiker fisik yang ditempelkan pada pohon dan dicetak melalui fitur QR pohon
- **Terkait**: [`ID_AND_TERRITORY_CODE_SPEC.md`](./ID_AND_TERRITORY_CODE_SPEC.md), [`PRODUCT_DESIGN_SPEC.md`](./PRODUCT_DESIGN_SPEC.md)

## Keputusan rancangan

Label fisik hanya mencetak:

1. QR code pohon.
2. Kode pohon singkat yang dapat dibaca manusia.

Contoh tata letak:

```text
[ QR CODE ]

A001
```

Tidak ada nama varietas, nama pohon, nama kebun, umur/tanggal tanam, status, URL, atau token QR tercetak sebagai teks pada label.

## Format kode singkat

Format yang diusulkan adalah `[KODE_KEBUN][NOMOR_URUT_POHON]`.

- `A` adalah kode singkat kebun.
- `001` adalah nomor urut pohon di dalam kebun tersebut.
- Contoh: `A001`, `A002`, dan seterusnya.
- Angka tersebut adalah **nomor urut pohon**, bukan umur pohon. Umur/tanggal tanam tetap merupakan data pohon dan tidak dicetak pada label.
- Kode singkat ini adalah teks bantu identifikasi pada label, bukan primary key, foreign key, atau token QR.
- QR tetap menggunakan token publik unik yang ditautkan ke record pohon. Pemindaian QR membuka informasi pohon yang diizinkan untuk publik.

> **Catatan penamaan:** Frasa awal “nomor umur pohon” ditafsirkan sebagai nomor urut pohon karena contoh `001`, `002` adalah urutan, bukan satuan umur. Umur pohon tetap disimpan terpisah.

## Aturan visual dan cetak

- QR menjadi elemen visual utama, berukuran cukup besar dan memiliki ruang kosong/kontras yang memadai untuk dipindai.
- Kode singkat dicetak jelas di bawah QR, dengan ukuran yang mudah dibaca saat label terpasang di pohon.
- Hindari elemen dekoratif, informasi tambahan, atau teks kecil yang mengurangi keterbacaan dan area QR.
- Lembar cetak dapat memuat banyak label, tetapi setiap label individual mengikuti isi yang sama: QR dan kode singkat.
- Terapkan aturan ini pada semua keluaran yang dimaksudkan untuk menjadi label fisik, termasuk cetak massal maupun label satu pohon.
- Preview QR untuk administrasi boleh menyertakan metadata di antarmuka layar, tetapi metadata tersebut tidak ikut dicetak pada label fisik.

## Batas identitas dan keunikan

- Token QR mengidentifikasi pohon secara unik saat dipindai.
- Kode singkat membantu petugas mengenali label secara manual; kode singkat tidak menggantikan token atau ID internal.
- Kode kebun sebaiknya unik dalam cakupan sistem agar kode cetak mudah dibedakan. Jika kode kebun hanya unik dalam wilayah tertentu, aturan pembentukan/pencegahan benturan kode perlu ditetapkan sebelum implementasi.
- Nomor urut pohon dialokasikan dalam lingkup kebunnya dan tidak boleh dipakai ulang pada kebun yang sama setelah pohon dihapus.
- Perubahan varietas atau umur tidak mengubah label. Perubahan kode kebun atau pemindahan pohon perlu mengikuti keputusan kode identitas terpisah; jangan mengganti token QR hanya karena teks kode berubah.

## Perbedaan dari runtime saat ini

Template cetak web saat ini mencetak nama kebun, nama pohon, varietas bila ada, serta kode identifikasi pohon. Spesifikasi ini mengusulkan perubahan isi **label fisik** menjadi QR dan kode singkat saja. Ini adalah rancangan target dan tidak menyatakan bahwa template/runtime sudah berubah.

## Kriteria penerimaan

- [ ] Setiap label fisik hanya menampilkan QR dan kode singkat pohon.
- [ ] Contoh kode mengikuti pola seperti `A001`; huruf menunjukkan kode kebun dan angka menunjukkan nomor urut pohon dalam kebun.
- [ ] Varietas dan umur/tanggal tanam tidak dicetak.
- [ ] URL dan token QR tidak dicetak sebagai teks.
- [ ] QR pada label dapat dipindai dan mengarah ke record pohon yang benar.
- [ ] Cetak massal dan cetak satu pohon memakai format label yang sama.
- [ ] UI preview/admin tetap dapat menampilkan metadata di layar tanpa memasukkannya ke hasil label fisik.
