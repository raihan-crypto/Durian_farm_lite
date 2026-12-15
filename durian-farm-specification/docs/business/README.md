# Business Requirements & Business Rules

> **Status**: `VERIFIED` (Disinkronkan dari audit kode aktual `durian-farm-api` @ `e1cd11c` pada `2026-11-25`)

## Daftar Dokumen

- [`BUSINESS_RULES.md`](./BUSINESS_RULES.md) — Spesifikasi aktor, 5 role aktif (+ 3 legacy), 12 modul bisnis, aturan penomoran wilayah & NIK pohon, workflow approval blok, siklus hidup data, dan gap implementasi terverifikasi.
- [`BUSINESS_RULES_PRODUCT_DRAFT.md`](./BUSINESS_RULES_PRODUCT_DRAFT.md) — Usulan aturan bisnis dari inventaris produk terbaru; mencatat perubahan dan konflik yang perlu diputuskan sebelum implementasi, tanpa menggantikan aturan `VERIFIED`.
- [`PRD_SISTEM_DURIAN_FARM.md`](./PRD_SISTEM_DURIAN_FARM.md) — PRD menyeluruh `DRAFT` yang merangkum fungsi sistem menjadi blueprint produk lintas teknologi dari inventaris fitur dan spesifikasi yang tersedia.
- [`PRD_KEBUN_DAN_WILAYAH.md`](./PRD_KEBUN_DAN_WILAYAH.md) — PRD fitur `DRAFT` untuk onboarding owner, daftar/detail “Kebun Saya”, pencarian, pengelolaan kebun, dan scoping akses. Usulan ini belum menggantikan PRD dasar dan membutuhkan review dampak sebelum implementasi.
- Alur pembuatan kebun Petani terbaru (Nama Kebun saja, tanpa Draft) dan penggunaan ulang **Lengkapi data** dijabarkan pada [`FARMER_GARDEN_CREATION_FLOW_SPEC.md`](../design/FARMER_GARDEN_CREATION_FLOW_SPEC.md), berstatus `DRAFT` dan belum diterapkan.
- Katalog wilayah seluruh Indonesia dan aturan daftar operasional Desa/Blok Admin dirinci pada [`NATIONAL_TERRITORY_CATALOG_SPEC.md`](../design/NATIONAL_TERRITORY_CATALOG_SPEC.md), berstatus `DRAFT` dan belum diterapkan.
- Kebutuhan filter Desa/Blok/Kebun serta tampilan kode dan jalur parent katalog Admin dirinci pada [`TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md`](../design/TERRITORY_FILTERS_AND_REFERENCE_DISPLAY_SPEC.md), berstatus `DRAFT` dan belum diterapkan.
- [`PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md`](./PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN.md) — PRD `DRAFT` untuk perubahan struktur sidebar web dan susunan dashboard, tanpa mengubah aturan permission atau sumber data.
- [`PRD_ADMIN_WORKSPACE_UX_REDESIGN.md`](./PRD_ADMIN_WORKSPACE_UX_REDESIGN.md) — PRD `DRAFT` terpisah untuk UX workspace Admin berbasis tugas, dashboard bertindak, pola daftar/detail, dan prioritas penerapan; tidak menggantikan PRD Petani.
- [`PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md`](./PRD_TERRITORY_GARDEN_DARKMODE_UPDATE.md) — PRD `DRAFT` untuk pilihan administrasi wilayah nasional, detail Desa/Blok/Kebun, soft delete dan restore, ID hash/kode Desa target, serta pembaruan warna dark mode.
- [`../design/ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md) — Rancangan target ID hash, kode wilayah dan kode identifikasi pohon ringkas, lokasi kebun yang dapat dilengkapi bertahap, dan dampak migrasi lintas API/database/mobile.

## Sumber Bukti Utama

- Laporan Audit: [`../development/PHASE_2_BUSINESS_LOGIC_AUDIT.md`](../development/PHASE_2_BUSINESS_LOGIC_AUDIT.md)
- Repository Backend: `durian-farm-api` @ `e1cd11c` (`database/seeders/RbacSeeder.php`, `RoleRedesignSeeder.php`, `app/Services/*.php`, `app/Http/Controllers/Api/V1/*.php`).
