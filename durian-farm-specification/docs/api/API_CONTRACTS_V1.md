# REST API Contracts (`/api/v1`)

- **Status**: `VERIFIED` (terhadap `durian-farm-api` @ `e1cd11c`)
- **Tanggal Sinkronisasi**: `2026-11-25`
- **Base Prefix**: `/api/v1` (`bootstrap/app.php:14`, `routes/api.php:37`)
- **Total Endpoints**: `150` (`3` public/M2M + `147` `auth:sanctum`)

> Dokumen ini mencatat kontrak runtime yang telah diverifikasi (termasuk identifier UUID dan aturan kode saat ini). Rancangan target ID hash, kode Desa saja, serta pembuatan kebun ringan berada pada [`../design/ID_AND_TERRITORY_CODE_SPEC.md`](../design/ID_AND_TERRITORY_CODE_SPEC.md) dan belum mengubah endpoint berjalan.

---

## 1. Autentikasi, Header & Format Respons

### 1.1 Autentikasi
- **User API**: `Authorization: Bearer <sanctum_token>` (Laravel Sanctum v4.5.0, default TTL `43200` menit / 30 hari pada `config/sanctum.php:55`).
- **IoT Ingest**: Header `X-IoT-Ingest-Key: <key>` (`IotDeviceController.php:174-179`).
- **Public Tree**: Tanpa autentikasi; berbasis token QR 40 karakter alfanumerik (`TreeQrCodeService.php:19-27`).

### 1.2 Idempotency & Rate Limiting
- **Idempotency** (`IdempotencyMiddleware.php`): Aktif pada `POST /api/v1/activity-photos` dan `POST /api/v1/sync/push`. Mendukung header `X-Idempotency-Key` / `Idempotency-Key` (TTL cache 300s, atomic lock 10s, replay header `X-Idempotent-Replayed: true`, concurrent lock return `409`), serta rapid deduplication 2 detik (return `429`).
- **Rate Limiting Aktif** (`AppServiceProvider.php:37-98`, `routes/api.php`):
  - `auth-login`: 10 req/menit per `email|IP` (`POST /auth/login`).
  - `public-tree`: 30 req/menit per `IP` (`GET /public/trees/{token}` & web `GET /t/{token}`).
  - `iot-telemetry`: 10 fail/menit per IP; jika valid: 120/menit per `device_code` + 300/menit per IP (`POST /iot/telemetry`).
  - `photo-upload`: 30 req/menit per `user_id|IP` (`POST /activity-photos`).
  - `sync-batch`: 60 req/menit per `user_id|IP` (`POST /sync/push`).
  - **Gap (`API-01`)**: Limiter `api` (120/menit) didefinisikan di `AppServiceProvider.php:51-53` namun **belum dipasang** pada route group `auth:sanctum`.

### 1.3 Format Respons (`app/Traits/ApiResponse.php`)
- **Success**: `{"success": true, "message": "...", "data": ...}` (`data` dihilangkan jika `null`).
- **Paginated**: `data: { "items": [...], "pagination": { "current_page", "last_page", "per_page", "total" } }`.
- **Error (Controller/Middleware)**: `{"success": false, "message": "...", "errors": ...}`.
- **Error (Framework Validation/Auth)**: `{"message": "...", "errors": {...}}` (JSON otomatis via `bootstrap/app.php:26-28`).

---

## 2. Daftar Lengkap Endpoint Aktual (`routes/api.php`)

### 2.1 Public & IoT Ingest (3 Endpoint)
- `POST /api/v1/auth/login` — `AuthController@login` (`throttle:auth-login`)
- `GET /api/v1/public/trees/{token}` — `PublicTreeController@show` (`throttle:public-tree`)
- `POST /api/v1/iot/telemetry` — `IotDeviceController@ingestTelemetry` (`throttle:iot-telemetry`, `X-IoT-Ingest-Key`)

### 2.2 Auth Session, RBAC, Organizations & Users (14 Endpoint — `auth:sanctum`)
- `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` — `AuthController` *(tanpa `permission:` middleware)*
- `GET /api/v1/roles`, `GET /api/v1/permissions` — `RbacController` (`permission:roles.view`)
- `GET|POST /api/v1/organizations`, `GET|PUT|DELETE /api/v1/organizations/{id}` — `OrganizationController` (`organizations.view` / `organizations.manage`)
- `GET|POST /api/v1/users`, `GET|PUT|DELETE /api/v1/users/{id}` — `UserController` (`users.view` / `users.manage`; `DELETE` menonaktifkan `is_active = false`)

### 2.3 Territory, Ownership & Assignments (40 Endpoint — `auth:sanctum`)
- `GET /api/v1/my-assignments` — `FarmerController@myAssignments` *(tanpa `permission:` middleware)*
- `GET /api/v1/territory/catalog` — `VillageController@catalog` (`permission:gardens.manage,territory.view`, query bertingkat `level`, `parent_code`, `search`, `per_page`)
- `GET /api/v1/territory/completion-options` — `VillageController@completionOptions` (`permission:gardens.manage,territory.view`)
- `POST /api/v1/territory/resolve-village-blocks` — `VillageController@resolveVillageBlocks` (`permission:gardens.manage,territory.manage`)
- `GET|POST /api/v1/villages`, `GET|PUT|DELETE /api/v1/villages/{id}`, `PUT|DELETE /api/v1/villages/{id}/coordinates` — `VillageController` (`territory.view` / `territory.manage`; koordinat perwakilan Desa khusus `super_admin` dan tidak diekspos ke Petani/publik)
- `GET|POST /api/v1/blocks`, `GET|PUT|DELETE /api/v1/blocks/{id}` — `BlockController` (`territory.view`, `territory.manage`, `blocks.request`)
- `POST /api/v1/blocks/{id}/approve`, `POST /api/v1/blocks/{id}/reject` — `BlockController` (`territory.manage`)
- `GET|POST /api/v1/blocks/{id}/farmers`, `PUT|DELETE /api/v1/blocks/{id}/farmers/{assignmentId}` — `BlockController` (`territory.view` / `ownership.manage`)
- `GET|POST /api/v1/gardens`, `GET|PUT|DELETE /api/v1/gardens/{id}` — `GardenController` (`territory.view` / `gardens.manage,territory.manage`)
- `GET|POST /api/v1/gardens/{id}/owners`, `PUT|DELETE /api/v1/gardens/{id}/owners/{ownershipId}` — `GardenController` (`territory.view` / `ownership.manage`)
- `GET|POST /api/v1/gardens/{id}/farmers`, `PUT|DELETE /api/v1/gardens/{id}/farmers/{assignmentId}` — `GardenController` (`territory.view` / `gardens.manage,ownership.manage`)
- `GET|POST /api/v1/owners`, `GET|PUT|DELETE /api/v1/owners/{id}` — `OwnerController` (`ownership.view` / `ownership.manage`) *(GAP `SEC-01`: belum di-scope wilayah)*
- `GET|POST /api/v1/farmers`, `GET|PUT|DELETE /api/v1/farmers/{id}` — `FarmerController` (`ownership.view` / `ownership.manage`)

### 2.4 Varieties, Trees, Measurements, Photos & QR Code (25 Endpoint — `auth:sanctum`)
- `GET|POST /api/v1/durian-varieties`, `GET|PUT|DELETE /api/v1/durian-varieties/{id}`, `POST|DELETE /api/v1/durian-varieties/{id}/photo` — `DurianVarietyController` (`trees.view` / `varieties.manage`)
- `GET /api/v1/trees/statuses`, `GET /api/v1/trees/qr-public-fields`, `GET|POST /api/v1/trees`, `GET|PUT|DELETE /api/v1/trees/{id}`, `GET /api/v1/trees/{id}/history` — `TreeController` / `TreeQrCodeController` (`trees.view` / `trees.manage`)
- `GET /api/v1/trees/{id}/measurements`, `POST /api/v1/tree-measurements`, `GET /api/v1/tree-measurements/{id}` — `TreeMeasurementController` (`trees.view` / `trees.measure`)
- `GET|POST /api/v1/trees/{id}/photos`, `DELETE /api/v1/trees/{id}/photos/{photoId}` — `TreePhotoController` (`trees.view` / `trees.manage,trees.measure` / `trees.manage`)
- `GET|PUT /api/v1/trees/{id}/qr-code`, `POST /api/v1/trees/{id}/qr-code/regenerate`, `GET /api/v1/trees/{id}/qr-code/image` — `TreeQrCodeController` (`trees.view` / `trees.manage`)

### 2.5 Products & Plantation Activities & Media (29 Endpoint — `auth:sanctum`)
- `GET|POST /api/v1/product-categories`, `GET|PUT|DELETE /api/v1/product-categories/{id}` — `ProductCategoryController` (`products.view` / `products.manage`)
- `GET|POST /api/v1/agricultural-products`, `GET|PUT|DELETE /api/v1/agricultural-products/{id}` — `AgriculturalProductController` (`products.view` / `products.manage`)
- `GET /api/v1/fertilization-records/methods`, `GET|POST /api/v1/fertilization-records`, `GET /api/v1/fertilization-records/{id}` — `FertilizationRecordController` (`activities.view` / `activities.record`)
- `GET|POST /api/v1/spraying-records`, `GET /api/v1/spraying-records/{id}` — `SprayingRecordController` (`activities.view` / `activities.record`)
- `GET /api/v1/flowering-records/statuses`, `GET|POST /api/v1/flowering-records`, `GET /api/v1/flowering-records/{id}` — `FloweringRecordController` (`activities.view` / `activities.record`)
- `GET /api/v1/fruit-development-records/stages`, `GET|POST /api/v1/fruit-development-records`, `GET /api/v1/fruit-development-records/{id}` — `FruitDevelopmentRecordController` (`activities.view` / `activities.record`)
- `GET|POST /api/v1/activity-photos`, `GET|DELETE /api/v1/activity-photos/{id}` — `ActivityPhotoController` (`activities.view`, `activities.record,trees.manage,trees.measure`, `throttle:photo-upload`, `idempotent`)

### 2.6 Harvest, Reports, Dashboard, Sync, Weather, IoT & Audit (39 Endpoint — `auth:sanctum`)
- `GET|POST /api/v1/harvest-seasons`, `GET|PUT|DELETE /api/v1/harvest-seasons/{id}` — `HarvestSeasonController` (`harvest.view` / `harvest.manage`)
- `GET|POST /api/v1/harvest-sessions`, `GET|PUT|DELETE /api/v1/harvest-sessions/{id}` — `HarvestSessionController` (`harvest.view` / `harvest.manage,harvest.record` / `harvest.manage`)
- `GET|POST /api/v1/harvest-records`, `GET|PUT /api/v1/harvest-records/{id}` — `HarvestRecordController` (`harvest.view` / `harvest.record` / `harvest.manage,harvest.record`)
- `GET|POST /api/v1/harvest-sales` — daftar transaksi ter-scope dan pencatatan penjualan (`sales.view` / `sales.record`); `POST /api/v1/harvest-sales/{id}/confirm` (`sales.record`); `POST /api/v1/harvest-sales/{id}/void` (`sales.manage`). API ini menjadi sumber transaksi dan ringkasan Revenue bruto untuk tampilan penjualan per kebun maupun lintas kebun.
- `GET /api/v1/reports/harvest/summary`, `GET /api/v1/reports/harvest/comparison`, `GET /api/v1/reports/harvest/export` — `HarvestReportController` (`reports.view,harvest.view` / `reports.export`)
- `GET /api/v1/sync/bootstrap`, `GET /api/v1/sync/changes`, `POST /api/v1/sync/pull`, `POST /api/v1/sync/push`, `GET /api/v1/sync/logs` — `SyncController` (`sync.access`, `throttle:sync-batch`, `idempotent`, `audit.view`)
- `GET /api/v1/dashboard/summary` — `DashboardController` *(tanpa `permission:` middleware; di-scope `TerritoryScopeService`)*
- `GET /api/v1/weather`, `GET /api/v1/weather/latest`, `GET /api/v1/weather/forecast`, `POST /api/v1/weather/fetch` — `WeatherController` (`territory.view` / `territory.manage`; lokasi diselesaikan backend dari `Garden -> Block -> Village.reference_code` ke Data Prakiraan Cuaca Terbuka BMKG 3 hari tanpa menerima koordinat atau kode lokasi arbitrary dari klien; detail di [`BMKG_WEATHER_API_SPEC.md`](../design/BMKG_WEATHER_API_SPEC.md))
- `GET|POST /api/v1/monitoring-areas`, `GET|PUT|DELETE /api/v1/monitoring-areas/{id}` — `MonitoringAreaController` (`territory.view` / `territory.manage`)
- `GET|POST /api/v1/iot-devices`, `GET|PUT /api/v1/iot-devices/{id}`, `GET /api/v1/iot-devices/{id}/telemetry` — `IotDeviceController` (`territory.view` / `territory.manage`)
- `GET /api/v1/audit-logs`, `GET /api/v1/audit-logs/{id}` — `AuditLogController` (`audit.view`)
