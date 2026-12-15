# Data Dictionary (`durian-farm-api`)

- **Status**: `VERIFIED` (terhadap 50 file migration & 37 model Eloquent di `durian-farm-api` @ `e1cd11c`)
- **Tanggal Sinkronisasi**: `2026-11-25`
- **Total Tabel**: `45` (`37` domain + `8` framework/Sanctum)

> Kamus ini tetap mencatat skema runtime yang diverifikasi, termasuk UUID dan kolom kode yang saat ini ada. Rancangan target ID/kode ada di [`ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md) dan belum diterapkan ke database.

---

## 1. Konvensi Skema

- **Primary Key**:
  - `32` tabel domain memakai `CHAR(36)` UUID (`HasUuids`).
  - `3` tabel log/telemetri (`iot_telemetry`, `audit_logs`, `sync_logs`) memakai `BIGINT UNSIGNED AUTO_INCREMENT`.
  - `2` tabel pivot RBAC (`user_roles`, `role_permissions`) memakai composite PK.
- **Soft Deletes**: `23` tabel domain memiliki kolom `deleted_at` (`2026_11_22_000001_add_soft_deletes_to_tables.php`).
- **Timestamps**: Sebagian besar tabel memiliki `created_at` & `updated_at`; tabel append-only/item (`tree_measurements`, `fertilization_items`, `spraying_items`, `flowering_records`, `fruit_development_records`, `harvest_details`, `weather_records`, `iot_telemetry`, `tree_qr_codes`, `activity_photos`, `audit_logs`, `sync_logs`) hanya memiliki `created_at` (`const UPDATED_AT = null`).

---

## 2. Kamus Tabel Domain (37 Tabel)

### 2.1 Autentikasi, Organisasi & RBAC
| Tabel | Kolom Utama (Tipe, Nullability, Default) | Constraints & Indexes | SoftDelete |
|---|---|---|---|
| `organizations` | `id` UUID PK, `name` VARCHAR(150), `description` TEXT NULL | — | Ya |
| `roles` | `id` UUID PK, `name` VARCHAR(100), `description` TEXT NULL | `UNIQUE(name)` | Tidak |
| `permissions` | `id` UUID PK, `name` VARCHAR(150), `description` TEXT NULL | `UNIQUE(name)` | Tidak |
| `users` | `id` UUID PK, `organization_id` UUID NULL, `village_id` CHAR(36) NULL, `name` VARCHAR(150), `email` VARCHAR(150), `password` VARCHAR(255), `phone` VARCHAR(30) NULL, `is_active` BOOLEAN DEFAULT `true` | `UNIQUE(email)`, `IDX(organization_id, is_active)`, FK `organization_id`, FK `village_id` | Ya |
| `user_roles` | `user_id` UUID, `role_id` UUID *(no timestamps)* | `PK(user_id, role_id)`, `IDX(role_id)`, FK cascade | Tidak |
| `role_permissions` | `role_id` UUID, `permission_id` UUID *(no timestamps)* | `PK(role_id, permission_id)`, `IDX(permission_id)`, FK cascade | Tidak |

### 2.2 Wilayah, Kepemilikan & Penugasan
| Tabel | Kolom Utama (Tipe, Nullability, Default) | Constraints & Indexes | SoftDelete |
|---|---|---|---|
| `owners` | `id` UUID PK, `user_id` CHAR(36) NULL, `owner_type` ENUM(`individual`,`organization`) DEFAULT `individual`, `name` VARCHAR(150), `phone` VARCHAR(30) NULL, `address` TEXT NULL | FK `user_id -> users (set null)` | Ya |
| `farmers` | `id` UUID PK, `user_id` UUID NULL, `name` VARCHAR(150), `phone` VARCHAR(30) NULL, `address` TEXT NULL | `IDX(user_id)`, FK `user_id -> users (set null)` | Ya |
| `territory_references` | `id` UUID PK, `level` VARCHAR(20), `code` VARCHAR(30), `parent_code` VARCHAR(30) NULL, `name` VARCHAR(150), `source` VARCHAR(150) NULL, `version` VARCHAR(80) NULL, `effective_date` DATE NULL, `is_active` BOOLEAN DEFAULT `true` | `UNIQUE(level, code)`, `IDX(level, parent_code, name)` | Tidak |
| `villages` | `id` UUID PK, `name` VARCHAR(150), `village_code` VARCHAR(10) NULL, `reference_code` VARCHAR(30) NULL, `district` VARCHAR(150) NULL, `regency` VARCHAR(150) NULL, `province` VARCHAR(150) NULL, `latitude` DECIMAL(10,7) NULL, `longitude` DECIMAL(10,7) NULL, `coordinate_source` VARCHAR(100) NULL | `IDX(reference_code)` | Ya |
| `blocks` | `id` UUID PK, `village_id` UUID, `name` VARCHAR(100), `block_code` VARCHAR(10) NULL, `area_hectares` DECIMAL(12,4) NULL, `description` TEXT NULL, `approval_status` VARCHAR(30) DEFAULT `approved`, `requested_by` CHAR(36) NULL | `IDX(village_id)`, FK `village_id (cascade)`, FK `requested_by (set null)` | Ya |
| `gardens` | `id` UUID PK, `block_id` UUID NULL *(NULL saat lokasi belum dilengkapi)*, `name` VARCHAR(150), `ownership_type` VARCHAR(30) DEFAULT `individual`, `garden_code` VARCHAR(20) NULL, `area_m2` DECIMAL(14,2) NULL, `area_hectares` DECIMAL(12,4) NULL, `address` TEXT NULL, `latitude` DECIMAL(10,7) NULL, `longitude` DECIMAL(10,7) NULL, `description` TEXT NULL, `status` VARCHAR(30) DEFAULT `active` | `IDX(block_id)`, FK `block_id (cascade)` | Ya |
| `garden_owners` | `id` UUID PK, `garden_id` UUID, `owner_id` UUID, `ownership_percentage` DECIMAL(5,2) NULL, `start_date` DATE NULL, `end_date` DATE NULL | `UNIQUE(garden_id, owner_id, start_date)`, `IDX(owner_id)`, FK cascade | Tidak |
| `garden_farmers` | `id` UUID PK, `garden_id` UUID, `farmer_id` UUID, `assignment_date` DATE NULL, `end_date` DATE NULL | `UNIQUE(garden_id, farmer_id, assignment_date)`, `IDX(farmer_id)`, FK cascade | Tidak |
| `block_farmers` | `id` UUID PK, `block_id` UUID, `farmer_id` UUID, `assignment_date` DATE NULL, `end_date` DATE NULL | `UNIQUE(block_id, farmer_id, assignment_date)`, `IDX(farmer_id)`, FK cascade | Tidak |

### 2.3 Varietas, Pohon, Pengukuran & QR Code
| Tabel | Kolom Utama (Tipe, Nullability, Default) | Constraints & Indexes | SoftDelete |
|---|---|---|---|
| `durian_varieties` | `id` UUID PK, `code` VARCHAR(50) NULL, `name` VARCHAR(150), `origin` VARCHAR(150) NULL, `description` TEXT NULL, `characteristics` TEXT NULL, `photo_path` VARCHAR(500) NULL, `is_active` BOOLEAN DEFAULT `true` | `UNIQUE(name)`, `UNIQUE(code)`, `IDX(is_active)` | Ya |
| `trees` | `id` UUID PK, `garden_id` UUID, `variety_id` UUID NULL, `tree_code` VARCHAR(100), `tree_identity_number` VARCHAR(50) NULL, `tree_name` VARCHAR(150) NULL, `planted_at` DATE NULL, `planting_age_months` UINT NULL, `initial_diameter_cm` DECIMAL(8,2) NULL, `initial_height_m` DECIMAL(8,2) NULL, `initial_canopy_width_m` DECIMAL(8,2) NULL, `latitude` DECIMAL(10,7) NULL, `longitude` DECIMAL(10,7) NULL, `status` ENUM(`active`,`inactive`,`unproductive`,`sick`,`monitoring`,`dead`,`removed`) DEFAULT `active`, `notes` TEXT NULL, `photo_path` VARCHAR(500) NULL | `UNIQUE(garden_id, tree_code)`, `UNIQUE(id, garden_id)`, `IDX(variety_id)`, `IDX(status)`, `IDX(tree_identity_number)`, `IDX(garden_id, status)`, `IDX(garden_id, created_at)` | Ya |
| `tree_measurements` | `id` UUID PK, `tree_id` UUID, `measured_at` DATETIME, `diameter_cm` DECIMAL(8,2) NULL, `height_m` DECIMAL(8,2) NULL, `canopy_width_m` DECIMAL(8,2) NULL, `notes` TEXT NULL, `recorded_by` UUID NULL, `created_at` | `IDX(tree_id, measured_at)`, `IDX(measured_at)`, `IDX(recorded_by)` | Ya |
| `tree_qr_codes` | `id` UUID PK, `tree_id` UUID, `qr_code` VARCHAR(255), `public_token` VARCHAR(100), `generated_at` DATETIME, `is_active` BOOLEAN DEFAULT `true`, `public_fields` JSON NULL, `created_at` | `UNIQUE(tree_id)`, `UNIQUE(qr_code)`, `UNIQUE(public_token)` | Tidak |

### 2.4 Produk Pertanian & Aktivitas Perkebunan
| Tabel | Kolom Utama (Tipe, Nullability, Default) | Constraints & Indexes | SoftDelete |
|---|---|---|---|
| `product_categories` | `id` UUID PK, `name` VARCHAR(120), `description` TEXT NULL, `is_active` BOOLEAN DEFAULT `true` | `UNIQUE(name)`, `IDX(is_active)` | Ya |
| `agricultural_products` | `id` UUID PK, `category_id` UUID, `name` VARCHAR(150), `brand` VARCHAR(120) NULL, `active_ingredient` VARCHAR(150) NULL, `unit` VARCHAR(50) NULL, `description` TEXT NULL, `is_active` BOOLEAN DEFAULT `true` | `IDX(category_id)`, `IDX(is_active)`, FK cascade | Ya |
| `fertilization_records` | `id` UUID PK, `tree_id` UUID, `activity_date` DATETIME, `method` ENUM(`tabur`,`kocor`,`semprot_daun`,`lainnya`) DEFAULT `tabur`, `dosage_notes` TEXT NULL, `notes` TEXT NULL, `recorded_by` UUID NULL | `IDX(tree_id, activity_date)`, `IDX(activity_date)`, `IDX(recorded_by)` | Ya |
| `fertilization_items` | `id` UUID PK, `fertilization_record_id` UUID, `product_id` UUID, `quantity` DECIMAL(12,3) NULL, `unit` VARCHAR(50) NULL, `notes` TEXT NULL, `created_at` | `IDX(fertilization_record_id)`, `IDX(product_id)` | Ya |
| `spraying_records` | `id` UUID PK, `tree_id` UUID, `activity_date` DATETIME, `spraying_method` VARCHAR(100) NULL, `dosage_notes` TEXT NULL, `notes` TEXT NULL, `recorded_by` UUID NULL | `IDX(tree_id, activity_date)`, `IDX(activity_date)`, `IDX(recorded_by)` | Ya |
| `spraying_items` | `id` UUID PK, `spraying_record_id` UUID, `product_id` UUID, `quantity` DECIMAL(12,3) NULL, `unit` VARCHAR(50) NULL, `notes` TEXT NULL, `created_at` | `IDX(spraying_record_id)`, `IDX(product_id)` | Ya |
| `flowering_records` | `id` UUID PK, `tree_id` UUID, `flowering_date` DATE, `flowering_status` ENUM(`mulai`,`berbunga`,`selesai`) DEFAULT `mulai`, `flower_count` UINT NULL, `notes` TEXT NULL, `recorded_by` UUID NULL, `created_at` | `IDX(tree_id, flowering_date)`, `IDX(flowering_date, flowering_status)`, `IDX(recorded_by)` | Ya |
| `fruit_development_records` | `id` UUID PK, `tree_id` UUID, `observation_date` DATE, `fruit_count` UINT NULL, `development_stage` ENUM(`pentil`,`pembesaran`,`pematangan`,`siap_panen`,`lainnya`) NULL, `notes` TEXT NULL, `recorded_by` UUID NULL, `created_at` | `IDX(tree_id, observation_date)`, `IDX(observation_date, development_stage)`, `IDX(recorded_by)` | Ya |

### 2.5 Panen, Cuaca, IoT, Media, Audit & Sync
| Tabel | Kolom Utama (Tipe, Nullability, Default) | Constraints & Indexes | SoftDelete |
|---|---|---|---|
| `harvest_seasons` | `id` UUID PK, `garden_id` UUID, `name` VARCHAR(150), `start_date` DATE, `end_date` DATE NULL, `status` ENUM(`planned`,`active`,`completed`) DEFAULT `active`, `notes` TEXT NULL | `UNIQUE(id, garden_id)`, `IDX(garden_id, start_date)`, `IDX(garden_id, status)` | Ya |
| `harvest_sessions` | `id` UUID PK, `season_id` UUID, `garden_id` UUID, `harvest_date` DATETIME, `session_name` VARCHAR(150) NULL, `weather_condition` VARCHAR(100) NULL, `notes` TEXT NULL, `recorded_by` UUID NULL | `UNIQUE(id, garden_id)`, `IDX(garden_id, harvest_date)`, Composite FK `(season_id, garden_id)` | Ya |
| `harvest_records` | `id` UUID PK, `session_id` UUID, `garden_id` UUID, `tree_id` UUID, `fruit_count` UINT DEFAULT `0`, `total_weight_kg` DECIMAL(12,3) DEFAULT `0.000`, `notes` TEXT NULL | `UNIQUE(session_id, tree_id)`, `IDX(garden_id, created_at)`, Composite FKs `(session_id, garden_id)` & `(tree_id, garden_id)` | Ya |
| `harvest_details` | `id` UUID PK, `harvest_record_id` UUID, `fruit_grade` VARCHAR(50) NULL, `fruit_count` UINT DEFAULT `0`, `weight_kg` DECIMAL(12,3) DEFAULT `0.000`, `notes` TEXT NULL, `created_at` | `IDX(harvest_record_id)` | Ya |
| `monitoring_areas` | `id` UUID PK, `garden_id` UUID, `name` VARCHAR(150), `description` TEXT NULL, `latitude` DECIMAL(10,7) NULL, `longitude` DECIMAL(10,7) NULL, `area_hectares` DECIMAL(12,4) NULL | `IDX(garden_id)` | Tidak |
| `weather_records` | `id` UUID PK, `monitoring_area_id` UUID NULL, `garden_id` UUID NULL, `recorded_at` DATETIME, `temperature_c` DECIMAL(6,2) NULL, `humidity_percent` DECIMAL(6,2) NULL, `rainfall_mm` DECIMAL(10,2) NULL, `wind_speed` DECIMAL(8,2) NULL, `weather_condition` VARCHAR(100) NULL, `source` VARCHAR(100) NULL, `raw_data` LONGTEXT NULL, `created_at` | `IDX(monitoring_area_id, recorded_at)`, `IDX(garden_id, recorded_at)` | Tidak |
| `iot_devices` | `id` UUID PK, `monitoring_area_id` UUID, `device_code` VARCHAR(100), `device_name` VARCHAR(150), `device_type` VARCHAR(100), `manufacturer` VARCHAR(100) NULL, `installation_date` DATE NULL, `last_seen_at` DATETIME NULL, `status` ENUM(`active`,`inactive`,`maintenance`,`offline`) DEFAULT `active`, `description` TEXT NULL | `UNIQUE(device_code)`, `IDX(monitoring_area_id)` | Tidak |
| `iot_telemetry` | `id` BIGINT AI PK, `device_id` UUID, `recorded_at` DATETIME, `temperature_c` DECIMAL(6,2) NULL, `humidity_percent` DECIMAL(6,2) NULL, `soil_moisture_percent` DECIMAL(6,2) NULL, `rainfall_mm` DECIMAL(10,2) NULL, `battery_percent` DECIMAL(6,2) NULL, `additional_data` LONGTEXT NULL, `created_at` | `IDX(device_id, recorded_at)` | Tidak |
| `activity_photos` | `id` UUID PK, `activity_type` VARCHAR(50), `activity_id` UUID, `file_path` VARCHAR(500), `thumbnail_path` VARCHAR(500) NULL, `file_name` VARCHAR(255) NULL, `mime_type` VARCHAR(100) NULL, `file_size_bytes` UBIGINT NULL, `width` UINT NULL, `height` UINT NULL, `caption` TEXT NULL, `uploaded_by` UUID NULL, `created_at` | `IDX(activity_type, activity_id)`, `IDX(activity_type, created_at)`, `IDX(uploaded_by)` | Ya |
| `audit_logs` | `id` BIGINT AI PK, `user_id` UUID NULL, `action` VARCHAR(50), `table_name` VARCHAR(100), `record_id` VARCHAR(100), `old_values` LONGTEXT NULL, `new_values` LONGTEXT NULL, `ip_address` VARCHAR(45) NULL, `user_agent` TEXT NULL, `created_at` | `IDX(user_id)`, `IDX(created_at)`, `IDX(table_name, record_id)` | Tidak |
| `sync_logs` | `id` BIGINT AI PK, `user_id` UUID NULL, `device_identifier` VARCHAR(150) NULL, `client_transaction_id` VARCHAR(100), `entity_type` VARCHAR(100), `entity_id` VARCHAR(100), `sync_status` ENUM(`pending`,`success`,`failed`,`conflict`) DEFAULT `pending`, `error_message` TEXT NULL, `synced_at` DATETIME NULL, `created_at` | `UNIQUE(client_transaction_id)`, `IDX(user_id)`, `IDX(sync_status)`, `IDX(entity_type, entity_id)` | Tidak |

---

## 3. Tabel Infrastruktur Framework & Sanctum (8 Tabel)

`password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `personal_access_tokens` (`uuidMorphs('tokenable')`, `token` VARCHAR(64) UNIQUE, `expires_at` indexed).
