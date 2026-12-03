# Entity-Relationship Diagram (ERD)

- **Status**: `VERIFIED` (terhadap 50 migration & 37 Eloquent models di `durian-farm-api` @ `e1cd11c`)
- **Tanggal Sinkronisasi**: `2026-11-25`

---

## 1. Domain Akses, Organisasi & Wilayah

```mermaid
erDiagram
    organizations ||--o{ users : "organization_id"
    villages ||--o{ users : "village_id"
    users ||--o{ user_roles : "user_id"
    roles ||--o{ user_roles : "role_id"
    roles ||--o{ role_permissions : "role_id"
    permissions ||--o{ role_permissions : "permission_id"

    villages ||--o{ blocks : "village_id"
    users ||--o{ blocks : "requested_by"
    blocks ||--o{ gardens : "block_id"

    users ||--o| owners : "user_id"
    users ||--o| farmers : "user_id"
    gardens ||--o{ garden_owners : "garden_id"
    owners ||--o{ garden_owners : "owner_id"
    gardens ||--o{ garden_farmers : "garden_id"
    farmers ||--o{ garden_farmers : "farmer_id"
    blocks ||--o{ block_farmers : "block_id"
    farmers ||--o{ block_farmers : "farmer_id"
```

## 2. Domain Pohon, Aktivitas, Produk & Panen

```mermaid
erDiagram
    gardens ||--o{ trees : "garden_id"
    durian_varieties ||--o{ trees : "variety_id"
    trees ||--o| tree_qr_codes : "tree_id"
    trees ||--o{ tree_measurements : "tree_id"

    product_categories ||--o{ agricultural_products : "category_id"
    trees ||--o{ fertilization_records : "tree_id"
    fertilization_records ||--o{ fertilization_items : "fertilization_record_id"
    agricultural_products ||--o{ fertilization_items : "product_id"

    trees ||--o{ spraying_records : "tree_id"
    spraying_records ||--o{ spraying_items : "spraying_record_id"
    agricultural_products ||--o{ spraying_items : "product_id"

    trees ||--o{ flowering_records : "tree_id"
    trees ||--o{ fruit_development_records : "tree_id"

    gardens ||--o{ care_activities : "garden_id"
    trees o|--o{ care_activities : "tree_id (optional target)"
    care_activities ||--o{ care_activity_items : "care_activity_id"
    agricultural_products ||--o{ care_activity_items : "product_id"

    gardens ||--o{ harvest_seasons : "garden_id"
    harvest_seasons ||--o{ harvest_sessions : "(season_id, garden_id)"
    gardens ||--o{ harvest_sessions : "garden_id"
    harvest_sessions ||--o{ harvest_records : "(session_id, garden_id)"
    trees ||--o{ harvest_records : "(tree_id, garden_id)"
    harvest_records ||--o{ harvest_details : "harvest_record_id"
```

## 3. Domain Cuaca, IoT, Media, Audit & Sync

```mermaid
erDiagram
    gardens ||--o{ monitoring_areas : "garden_id"
    gardens ||--o{ weather_records : "garden_id"
    monitoring_areas ||--o{ weather_records : "monitoring_area_id"
    monitoring_areas ||--o{ iot_devices : "monitoring_area_id"
    iot_devices ||--o{ iot_telemetry : "device_id"

    users ||--o{ activity_photos : "uploaded_by"
    users ||--o{ audit_logs : "user_id"
    users ||--o{ sync_logs : "user_id"
```

## 4. Catatan Relasi Khusus

1. **Composite Foreign Keys (Cross-Garden Integrity)**:
   - `harvest_sessions (season_id, garden_id)` -> `harvest_seasons (id, garden_id)` (`2026_11_18_050027`).
   - `harvest_records (session_id, garden_id)` -> `harvest_sessions (id, garden_id)` (`2026_11_18_050028`).
   - `harvest_records (tree_id, garden_id)` -> `trees (id, garden_id)` (`2026_11_18_050028`).
2. **Polimorfik `activity_photos`**:
   - `(activity_type, activity_id)` tidak memiliki DB-level FK; resolusi & validasi kepemilikan kebun ditangani oleh `App\Services\ActivityTargetResolver` untuk 8 tipe (`tree`, `tree_measurement`, `fertilization`, `spraying`, `flowering`, `fruit_development`, `harvest`, `harvest_session`).
