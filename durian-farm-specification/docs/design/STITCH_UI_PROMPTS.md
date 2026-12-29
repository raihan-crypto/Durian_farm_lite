# Prompt Google Stitch untuk Durian Farm

Gunakan prompt dasar di bawah pada awal proyek Stitch. Setelah itu, masukkan prompt layar secara bertahap dalam proyek yang sama agar gaya tetap konsisten. Bahasa antarmuka menggunakan Bahasa Indonesia. Ukuran desktop dan laptop adalah variasi responsif dari aplikasi web yang sama.

## 1. Prompt dasar

```text
Design a cohesive high fidelity UI for Durian Farm, an Indonesian durian plantation management system. Create a responsive web application and an Android mobile application using the same visual language.

Art direction: Botanical Field Ledger. Calm, practical and professional, inspired by a well organized field notebook. Use forest green #2B593F, warm background #F7F6F2, white surfaces #FFFFFF, text #18201A, secondary text #4E5A50 and dividers #E2E4DC. For dark mode use background #121613, surface #191F1B, text #ECEFE9, primary #8FC09E and secondary #A8B3AA. Use a clear humanist sans typeface, Roboto on Android. Use restrained rounded corners, subtle dividers, generous spacing and clear hierarchy. Avoid neon, decorative gradients, stacked cards and generic AI illustrations.

Desktop web at 1440 px: grouped left sidebar, top bar, breadcrumbs, spacious content, readable tables and contextual actions. Laptop at 1280 and 1024 px: compact collapsible sidebar, responsive grids, accessible filters and horizontally scrollable tables when necessary. Mobile Android at 390 px: one column, clear app bar, bottom navigation, large 48 dp touch targets, full screen forms and bottom sheets for short choices. Adapt the layout to each device.

Use Indonesian labels. Design light and dark variants, visible keyboard focus, readable contrast and text labels alongside status icons. Show loading, empty, failure and success states. Keep data and actions within each user's role and assigned scope. Do not invent features or metrics. Use realistic illustrative content only where needed to demonstrate the layout.
```

## 2. Web

Masukkan satu prompt berikut untuk setiap kelompok layar. Pertahankan navigasi dan komponen dari prompt dasar.

### Landing dan akun

```text
Create a public landing page for Durian Farm with a concise product introduction, a restrained real plantation photo, feature overview and a clear Masuk button. Also design Login and Daftar Akun forms with labels, validation and loading states. Account registration does not ask for village, block or garden. Design a public QR tree result page with only public tree information and an unavailable QR state. Use the shared design system.
```

### Dashboard

```text
Design the Durian Farm web dashboard for an authorized garden owner. Show the active account context, relevant garden, tree and harvest summaries, recent activities and a clear Daftarkan kebun action when no gardens exist. Include an administrator variant with scoped operational summaries and grouped sidebar navigation. Show desktop and laptop layouts, plus light and dark versions. Distinguish failed loading from zero data.
```

### Wilayah dan kebun

```text
Design web list and detail screens for Desa, Blok and Kebun. Use breadcrumbs, search, filters, readable tables and pagination. Garden rows show name, village, block, area in m², active owner and tree summary when available. Garden detail shows location, owners and related trees. Design the account owner flow to create a garden by name, then complete canonical location and area. Show a village government view for submitting block changes and an authorized admin review view. Actions depend on permission.
```

### Pohon dan QR

```text
Design web Pohon list and detail screens with search, garden, variety and status filters. Tree detail shows identity, garden, variety, planting date, photo, measurement history, activity and harvest history. Add a QR center with selection, preview and download actions for authorized users. Include empty results, loading and error states. Use consistent labels and compact tables.
```

### Aktivitas dan panen

```text
Design web screens for Aktivitas and Panen. Activity history supports filtering and contextual forms for pemupukan, penyemprotan, pembungaan and perkembangan buah. Panen includes seasons, sessions, records and summaries with filters by period and location. Show export only when permitted. Keep forms focused and retain input on validation errors.
```

### Administrasi dan monitoring

```text
Design web administration screens for Pemilik dan Pekerja, Varietas, Produk, and Sistem. Include ownership and assignment details, product categories, users, roles, organizations, audit history, sync logs and trash views where authorized. Design a Cuaca dan IoT monitoring screen with units, update times and unavailable data states. Do not add device controls. Reuse shared tables, filters and dialogs.
```

## 3. Aplikasi Android

```text
Design the Durian Farm Android field app at 390 px width. Start with Login, Beranda, Pohon, Scan QR and Sinkron navigation. Show active garden or assignment context, connection status, pending records and a clear field task action. Keep text readable outdoors, touch targets at least 48 dp and layouts usable with large text. Use the shared forest green visual system and show light and dark variants.
```

### Kebun dan pohon

```text
Design mobile Kebun, searchable Pohon list and Detail Pohon screens. Show only gardens and trees within the user's assignment or ownership. Display tree code, variety, garden, status, planting information, photo and history. Add a QR scanner screen with a clear camera permission explanation and a manual code search fallback. Preserve selected context when opening a task.
```

### Pencatatan lapangan

```text
Design mobile forms for Catat Pengukuran, Pemupukan, Penyemprotan, Pembungaan, Perkembangan Buah and Panen. Show selected garden and tree context, relevant fields with units, date, optional notes and photo where supported. For harvest, show season and session selection. Use one column, persistent labels and a clear Simpan action. Show validation with input retained. After offline save show Tersimpan di perangkat, menunggu sinkronisasi.
```

### Sinkronisasi dan profil

```text
Design mobile Sinkron screen with pending count, individual record and photo status, last sync time, retry action and conflict state. Clearly distinguish saved locally, waiting, synced and failed. Design Profil with active account, help and logout where available. Show offline, empty queue and network failure states using clear text and icons.
```

## 4. Urutan pengerjaan

1. Buat dashboard web dan beranda mobile sebagai acuan visual.
2. Minta variasi desktop 1440 px dan laptop 1280/1024 px dari dashboard yang sama.
3. Lanjutkan kelompok web dan mobile secara bertahap.
4. Minta variasi dark mode serta keadaan loading, kosong, gagal dan sukses.
5. Periksa konsistensi navigasi, label, kontras dan alur Login → Beranda → Kebun → Pohon → Catat → Sinkron.

Prompt ini adalah arahan desain. Fitur yang masih berupa usulan dalam spesifikasi perlu dikonfirmasi sebelum diterapkan ke aplikasi.
