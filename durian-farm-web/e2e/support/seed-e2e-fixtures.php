<?php

declare(strict_types=1);

/**
 * Isolated E2E database reset & fixture seeder.
 * SAFETY: Refuses to run unless DB_CONNECTION=sqlite and DB_DATABASE points to .e2e-tmp/e2e_testing.sqlite.
 */

$dbConnection = getenv('DB_CONNECTION') ?: '';
$dbDatabase = getenv('DB_DATABASE') ?: '';
$fixturesPath = getenv('E2E_FIXTURES_PATH') ?: '';
$testPassword = getenv('E2E_TEST_PASSWORD') ?: 'E2eTestPass123!';

if ($dbConnection !== 'sqlite' || ! str_ends_with(str_replace('\\', '/', $dbDatabase), '/.e2e-tmp/e2e_testing.sqlite')) {
    fwrite(STDERR, "[E2E SAFETY ABORT] Refusing to reset non-isolated database: connection={$dbConnection}, database={$dbDatabase}\n");
    exit(1);
}

$apiRoot = realpath(__DIR__.'/../../../durian-farm-api');
if ($apiRoot === false) {
    fwrite(STDERR, "[E2E ERROR] durian-farm-api directory not found.\n");
    exit(1);
}

$dbDir = dirname($dbDatabase);
if (! is_dir($dbDir)) {
    mkdir($dbDir, 0775, true);
}
if (file_exists($dbDatabase)) {
    unlink($dbDatabase);
}
touch($dbDatabase);

require $apiRoot.'/vendor/autoload.php';

/** @var \Illuminate\Foundation\Application $app */
$app = require $apiRoot.'/bootstrap/app.php';
$kernel = $app->make(\Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

// Double-check resolved Laravel DB config before migrating
if (config('database.default') !== 'sqlite' || config('database.connections.sqlite.database') !== $dbDatabase) {
    fwrite(STDERR, "[E2E SAFETY ABORT] Laravel resolved unexpected DB config.\n");
    exit(1);
}

$exitCode = $kernel->call('migrate:fresh', ['--force' => true]);
if ($exitCode !== 0) {
    fwrite(STDERR, "[E2E ERROR] migrate:fresh failed.\n");
    exit($exitCode);
}

$seedCode = $kernel->call('db:seed', ['--class' => 'Database\\Seeders\\RbacSeeder', '--force' => true]);
if ($seedCode !== 0) {
    fwrite(STDERR, "[E2E ERROR] RbacSeeder failed.\n");
    exit($seedCode);
}

use App\Models\AgriculturalProduct;
use App\Models\Block;
use App\Models\CareActivity;
use App\Models\CareActivityItem;
use App\Models\DurianVariety;
use App\Models\FertilizationItem;
use App\Models\FertilizationRecord;
use App\Models\Garden;
use App\Models\GardenOwner;
use App\Models\HarvestDetail;
use App\Models\HarvestRecord;
use App\Models\HarvestSale;
use App\Models\HarvestSaleItem;
use App\Models\HarvestSeason;
use App\Models\HarvestSession;
use App\Models\MonitoringArea;
use App\Models\Organization;
use App\Models\Owner;
use App\Models\ProductCategory;
use App\Models\Role;
use App\Models\TerritoryReference;
use App\Models\Tree;
use App\Models\TreeMeasurement;
use App\Models\User;
use App\Models\Village;
use App\Models\WeatherRecord;
use App\Services\TreeQrCodeService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

$hashedPassword = Hash::make($testPassword);
$superAdminRole = Role::where('name', 'super_admin')->firstOrFail();
$petaniRole = Role::where('name', 'petani')->firstOrFail();

// 1. Organization
$org = Organization::create([
    'name' => 'Koperasi Durian E2E',
    'description' => 'Organisasi khusus pengujian otomatis E2E',
]);

// 2. Territory Reference Catalog (Province -> Regency -> District -> Village)
$refProvince = TerritoryReference::create([
    'level' => 'province',
    'code' => '33',
    'parent_code' => null,
    'name' => 'Jawa Tengah',
    'source' => 'E2E-Catalog',
    'version' => '2026-e2e',
    'effective_date' => '2026-01-01',
    'is_active' => true,
]);

$refRegency = TerritoryReference::create([
    'level' => 'regency',
    'code' => '33.02',
    'parent_code' => '33',
    'name' => 'Kabupaten Banyumas',
    'source' => 'E2E-Catalog',
    'version' => '2026-e2e',
    'effective_date' => '2026-01-01',
    'is_active' => true,
]);

$refDistrict = TerritoryReference::create([
    'level' => 'district',
    'code' => '33.02.11',
    'parent_code' => '33.02',
    'name' => 'Kemranjen',
    'source' => 'E2E-Catalog',
    'version' => '2026-e2e',
    'effective_date' => '2026-01-01',
    'is_active' => true,
]);

$refVillageA = TerritoryReference::create([
    'level' => 'village',
    'code' => '33.02.11.2001',
    'parent_code' => '33.02.11',
    'name' => 'Alasmalang',
    'source' => 'E2E-Catalog',
    'version' => '2026-e2e',
    'effective_date' => '2026-01-01',
    'is_active' => true,
]);

$refVillageB = TerritoryReference::create([
    'level' => 'village',
    'code' => '33.02.11.2002',
    'parent_code' => '33.02.11',
    'name' => 'Sibalung',
    'source' => 'E2E-Catalog',
    'version' => '2026-e2e',
    'effective_date' => '2026-01-01',
    'is_active' => true,
]);

// 3. Operational Villages & Blocks
$villageA = Village::create([
    'name' => 'Alasmalang',
    'reference_code' => '33.02.11.2001',
    'district' => 'Kemranjen',
    'regency' => 'Kabupaten Banyumas',
    'province' => 'Jawa Tengah',
]);

$villageEmpty = Village::create([
    'name' => 'Sibalung',
    'reference_code' => '33.02.11.2002',
    'district' => 'Kemranjen',
    'regency' => 'Kabupaten Banyumas',
    'province' => 'Jawa Tengah',
]);

$blockA = Block::create([
    'village_id' => $villageA->id,
    'name' => 'Blok A Uji',
    'area_hectares' => 4.5,
    'description' => 'Blok operasional utama untuk fixture E2E',
    'approval_status' => 'approved',
]);

$blockPending = Block::create([
    'village_id' => $villageA->id,
    'name' => 'Blok Pending Uji',
    'area_hectares' => 2.0,
    'description' => 'Blok menunggu persetujuan untuk uji approval',
    'approval_status' => 'pending',
]);

$blockEmpty = Block::create([
    'village_id' => $villageA->id,
    'name' => 'Blok Kosong Uji',
    'area_hectares' => 1.5,
    'description' => 'Blok tanpa kebun untuk uji hapus aman',
    'approval_status' => 'approved',
]);

// 4. Master Varieties (2 active + 1 inactive)
$varMK = DurianVariety::create([
    'name' => 'Musang King',
    'code' => 'MK',
    'origin' => 'Malaysia',
    'description' => 'Varietas durian premium untuk pengujian E2E',
    'characteristics' => 'Kuning cerah, legit manis pahit',
    'is_active' => true,
]);

$varBW = DurianVariety::create([
    'name' => 'Bawor',
    'code' => 'BW',
    'origin' => 'Banyumas, Indonesia',
    'description' => 'Varietas lokal unggul Banyumas',
    'characteristics' => 'Daging tebal oranye, produktif',
    'is_active' => true,
]);

$varInactive = DurianVariety::create([
    'name' => 'Varietas Nonaktif E2E',
    'code' => 'VN',
    'origin' => 'Uji',
    'description' => 'Varietas nonaktif untuk uji filter',
    'characteristics' => 'Nonaktif',
    'is_active' => false,
]);

// 5. Product Categories & Agricultural Products
$catPupuk = ProductCategory::create([
    'name' => 'Pupuk E2E',
    'description' => 'Kategori pupuk aktif E2E',
    'is_active' => true,
]);

$catPestisida = ProductCategory::create([
    'name' => 'Pestisida E2E',
    'description' => 'Kategori pestisida aktif E2E',
    'is_active' => true,
]);

$catEmpty = ProductCategory::create([
    'name' => 'Kategori Kosong E2E',
    'description' => 'Kategori tanpa produk untuk uji hapus',
    'is_active' => true,
]);

$prodNpk = AgriculturalProduct::create([
    'category_id' => $catPupuk->id,
    'name' => 'NPK Mutiara E2E',
    'unit' => 'kg',
    'description' => 'Pupuk aktif untuk pemupukan E2E',
    'is_active' => true,
]);

$prodInactive = AgriculturalProduct::create([
    'category_id' => $catPupuk->id,
    'name' => 'Pupuk Nonaktif E2E',
    'unit' => 'kg',
    'description' => 'Produk nonaktif untuk uji filter',
    'is_active' => false,
]);

$prodFungisida = AgriculturalProduct::create([
    'category_id' => $catPestisida->id,
    'name' => 'Fungisida E2E',
    'unit' => 'ml',
    'description' => 'Fungisida aktif untuk penyemprotan E2E',
    'is_active' => true,
]);

// 6. Test Accounts: ADMIN, PETANI_A, PETANI_B
$admin = User::create([
    'organization_id' => $org->id,
    'name' => 'Super Admin E2E',
    'email' => 'e2e.admin@durianfarm.test',
    'phone' => '081111110001',
    'password' => $hashedPassword,
    'is_active' => true,
]);
$admin->roles()->sync([$superAdminRole->id]);

$petaniA = User::create([
    'organization_id' => $org->id,
    'name' => 'Petani A E2E',
    'email' => 'e2e.petani.a@durianfarm.test',
    'phone' => '081111110002',
    'password' => $hashedPassword,
    'is_active' => true,
]);
$petaniA->roles()->sync([$petaniRole->id]);

$ownerA = Owner::create([
    'user_id' => $petaniA->id,
    'owner_type' => 'individual',
    'name' => 'Petani A E2E',
    'phone' => '081111110002',
    'address' => 'Jl. Durian Uji No. 1, Alasmalang',
]);

$petaniB = User::create([
    'organization_id' => $org->id,
    'name' => 'Petani B E2E',
    'email' => 'e2e.petani.b@durianfarm.test',
    'phone' => '081111110003',
    'password' => $hashedPassword,
    'is_active' => true,
]);
$petaniB->roles()->sync([$petaniRole->id]);

$ownerB = Owner::create([
    'user_id' => $petaniB->id,
    'owner_type' => 'individual',
    'name' => 'Petani B E2E',
    'phone' => '081111110003',
    'address' => 'Jl. Rahasia No. 9, Alasmalang',
]);

// 7. Gardens
// Kebun A (lengkap, dimiliki Petani A, punya pohon, pengukuran, aktivitas, panen, penjualan)
$gardenA = Garden::create([
    'block_id' => $blockA->id,
    'name' => 'Kebun A Lengkap E2E',
    'ownership_type' => 'milik_sendiri',
    'area_m2' => 2500,
    'address' => 'Dusun 1, Alasmalang',
    'latitude' => -7.588120,
    'longitude' => 109.295410,
    'description' => 'Kebun utama lengkap untuk fixture Petani A',
    'status' => 'active',
]);
GardenOwner::create([
    'garden_id' => $gardenA->id,
    'owner_id' => $ownerA->id,
    'ownership_percentage' => 100,
    'start_date' => '2024-01-01',
]);

// Kebun B (draft / lokasi belum lengkap, dimiliki Petani A)
$gardenBDraft = Garden::create([
    'block_id' => null,
    'name' => 'Kebun B Draft E2E',
    'ownership_type' => 'milik_sendiri',
    'description' => 'Kebun baru dengan lokasi belum lengkap',
    'status' => 'active',
]);
GardenOwner::create([
    'garden_id' => $gardenBDraft->id,
    'owner_id' => $ownerA->id,
    'ownership_percentage' => 100,
    'start_date' => '2026-01-01',
]);

// Kebun C (kosong tanpa pohon, dimiliki Petani A — aman untuk uji hapus)
$gardenCEmpty = Garden::create([
    'block_id' => $blockA->id,
    'name' => 'Kebun C Kosong E2E',
    'ownership_type' => 'milik_sendiri',
    'area_m2' => 1000,
    'address' => 'Dusun 2, Alasmalang',
    'description' => 'Kebun kosong untuk uji soft-delete',
    'status' => 'active',
]);
GardenOwner::create([
    'garden_id' => $gardenCEmpty->id,
    'owner_id' => $ownerA->id,
    'ownership_percentage' => 100,
    'start_date' => '2025-01-01',
]);

// Kebun B-Owner (milik Petani B — tidak boleh terlihat Petani A)
$gardenSecretB = Garden::create([
    'block_id' => $blockA->id,
    'name' => 'Kebun Rahasia Petani B',
    'ownership_type' => 'milik_sendiri',
    'area_m2' => 1800,
    'address' => 'Dusun 3, Alasmalang',
    'description' => 'Kebun isolasi milik Petani B',
    'status' => 'active',
]);
GardenOwner::create([
    'garden_id' => $gardenSecretB->id,
    'owner_id' => $ownerB->id,
    'ownership_percentage' => 100,
    'start_date' => '2024-06-01',
]);

// 8. Trees & QR Codes
$qrService = app(TreeQrCodeService::class);

$treeA1 = Tree::create([
    'garden_id' => $gardenA->id,
    'variety_id' => $varMK->id,
    'tree_name' => 'Pohon A1 Musang King',
    'planted_at' => '2022-05-10',
    'planting_age_months' => 48,
    'initial_diameter_cm' => 20.0,
    'initial_height_m' => 4.8,
    'initial_canopy_width_m' => 3.5,
    'status' => 'active',
    'notes' => 'Pohon utama dengan histori lengkap',
]);
$treeA1Qr = $qrService->ensureForTree($treeA1);

$treeA2 = Tree::create([
    'garden_id' => $gardenA->id,
    'variety_id' => $varBW->id,
    'tree_name' => 'Pohon A2 Bawor Tanpa QR',
    'planted_at' => '2023-03-15',
    'planting_age_months' => 36,
    'initial_diameter_cm' => 15.0,
    'initial_height_m' => 3.6,
    'initial_canopy_width_m' => 2.8,
    'status' => 'active',
    'notes' => 'Pohon kedua tanpa QR awal',
]);

$treeA3Empty = Tree::create([
    'garden_id' => $gardenA->id,
    'variety_id' => $varBW->id,
    'tree_name' => 'Pohon A3 Hapus Aman',
    'planted_at' => '2025-01-10',
    'status' => 'active',
    'notes' => 'Pohon tanpa histori untuk uji hapus aman',
]);

$treeSecretB1 = Tree::create([
    'garden_id' => $gardenSecretB->id,
    'variety_id' => $varMK->id,
    'tree_name' => 'Pohon Rahasia B1',
    'planted_at' => '2022-08-01',
    'status' => 'active',
    'notes' => 'Pohon milik Petani B untuk uji isolasi',
]);
$treeSecretB1Qr = $qrService->ensureForTree($treeSecretB1);

// 9. Measurement on Tree A1
$measurementA1 = TreeMeasurement::create([
    'tree_id' => $treeA1->id,
    'measured_at' => Carbon::parse('2026-10-01 08:30:00'),
    'diameter_cm' => 22.5,
    'height_m' => 5.2,
    'canopy_width_m' => 4.1,
    'notes' => 'Pengukuran awal fixture E2E',
    'recorded_by' => $petaniA->id,
]);

// 10. Operational Activities on Kebun A / Tree A1
$fertRecord = FertilizationRecord::create([
    'tree_id' => $treeA1->id,
    'activity_date' => Carbon::parse('2026-10-15 09:00:00'),
    'method' => 'tabur',
    'notes' => 'Pemupukan fixture E2E',
    'recorded_by' => $petaniA->id,
]);
FertilizationItem::create([
    'fertilization_record_id' => $fertRecord->id,
    'product_id' => $prodNpk->id,
    'quantity' => 2.5,
    'unit' => 'kg',
]);

$careWatering = CareActivity::create([
    'activity_type' => 'watering',
    'garden_id' => $gardenA->id,
    'tree_id' => $treeA1->id,
    'activity_date' => Carbon::parse('2026-11-01 07:30:00'),
    'method' => 'Manual',
    'amount' => 30,
    'unit' => 'liter',
    'notes' => 'Penyiraman fixture E2E',
    'recorded_by' => $petaniA->id,
]);

// 11. Harvest Season, Session, Record, Details & Sale on Kebun A
$seasonA = HarvestSeason::create([
    'garden_id' => $gardenA->id,
    'name' => 'Musim Panen A 2026 E2E',
    'start_date' => '2026-11-01',
    'end_date' => '2026-12-31',
    'status' => 'active',
    'notes' => 'Musim panen fixture Kebun A',
]);

$sessionA = HarvestSession::create([
    'season_id' => $seasonA->id,
    'garden_id' => $gardenA->id,
    'harvest_date' => Carbon::parse('2026-11-20 08:00:00'),
    'session_name' => 'Sesi Panen A1 E2E',
    'weather_condition' => 'Cerah',
    'notes' => 'Sesi panen fixture Kebun A',
    'recorded_by' => $petaniA->id,
]);

$harvestRecordA1 = HarvestRecord::create([
    'session_id' => $sessionA->id,
    'garden_id' => $gardenA->id,
    'tree_id' => $treeA1->id,
    'fruit_count' => 10,
    'total_weight_kg' => 25.0,
    'notes' => 'Panen fixture Pohon A1',
]);

$harvestDetailA1 = HarvestDetail::create([
    'harvest_record_id' => $harvestRecordA1->id,
    'fruit_grade' => 'A',
    'fruit_count' => 10,
    'weight_kg' => 25.0,
    'notes' => 'Grade A fixture',
]);

$saleA1 = HarvestSale::create([
    'garden_id' => $gardenA->id,
    'sale_date' => '2026-11-21',
    'status' => 'confirmed',
    'reference_no' => 'INV-E2E-001',
    'buyer_name' => 'Pembeli Fixture E2E',
    'notes' => 'Penjualan fixture awal',
    'total_gross_idr' => 1500000,
    'recorded_by' => $petaniA->id,
    'confirmed_at' => Carbon::parse('2026-11-21 10:00:00'),
]);

HarvestSaleItem::create([
    'sale_id' => $saleA1->id,
    'harvest_record_id' => $harvestRecordA1->id,
    'harvest_detail_id' => $harvestDetailA1->id,
    'tree_id' => $treeA1->id,
    'unit' => 'kg',
    'quantity_sold' => 10.0,
    'unit_price_idr' => 150000,
    'line_total_idr' => 1500000,
]);

// 12. Monitoring Area & Weather Record for Monitoring/Weather panels
$monitoringAreaA = MonitoringArea::create([
    'garden_id' => $gardenA->id,
    'name' => 'Zona Pemantauan Kebun A',
    'description' => 'Area monitoring fixture E2E',
]);

WeatherRecord::create([
    'garden_id' => $gardenA->id,
    'monitoring_area_id' => $monitoringAreaA->id,
    'recorded_at' => Carbon::parse('2026-12-10 08:00:00'),
    'temperature_c' => 29.5,
    'humidity_percent' => 76.0,
    'rainfall_mm' => 4.2,
    'wind_speed' => 9.5,
    'weather_condition' => 'Cerah berawan',
    'source' => 'fixture-e2e',
]);

$manifest = [
    'password' => $testPassword,
    'users' => [
        'admin' => [
            'id' => $admin->id,
            'name' => $admin->name,
            'email' => $admin->email,
        ],
        'petaniA' => [
            'id' => $petaniA->id,
            'ownerId' => $ownerA->id,
            'name' => $petaniA->name,
            'email' => $petaniA->email,
        ],
        'petaniB' => [
            'id' => $petaniB->id,
            'ownerId' => $ownerB->id,
            'name' => $petaniB->name,
            'email' => $petaniB->email,
        ],
    ],
    'territory' => [
        'provinceName' => $refProvince->name,
        'regencyName' => $refRegency->name,
        'districtName' => $refDistrict->name,
        'villageA' => ['id' => $villageA->id, 'name' => $villageA->name, 'referenceCode' => $villageA->reference_code],
        'villageEmpty' => ['id' => $villageEmpty->id, 'name' => $villageEmpty->name, 'referenceCode' => $villageEmpty->reference_code],
        'blockA' => ['id' => $blockA->id, 'name' => $blockA->name],
        'blockPending' => ['id' => $blockPending->id, 'name' => $blockPending->name],
        'blockEmpty' => ['id' => $blockEmpty->id, 'name' => $blockEmpty->name],
    ],
    'varieties' => [
        'mk' => ['id' => $varMK->id, 'name' => $varMK->name, 'code' => $varMK->code],
        'bw' => ['id' => $varBW->id, 'name' => $varBW->name, 'code' => $varBW->code],
        'inactive' => ['id' => $varInactive->id, 'name' => $varInactive->name, 'code' => $varInactive->code],
    ],
    'products' => [
        'catPupuk' => ['id' => $catPupuk->id, 'name' => $catPupuk->name],
        'catPestisida' => ['id' => $catPestisida->id, 'name' => $catPestisida->name],
        'catEmpty' => ['id' => $catEmpty->id, 'name' => $catEmpty->name],
        'npk' => ['id' => $prodNpk->id, 'name' => $prodNpk->name],
        'inactive' => ['id' => $prodInactive->id, 'name' => $prodInactive->name],
        'fungisida' => ['id' => $prodFungisida->id, 'name' => $prodFungisida->name],
    ],
    'gardens' => [
        'gardenA' => ['id' => $gardenA->id, 'name' => $gardenA->name, 'areaM2' => 2500],
        'gardenBDraft' => ['id' => $gardenBDraft->id, 'name' => $gardenBDraft->name],
        'gardenCEmpty' => ['id' => $gardenCEmpty->id, 'name' => $gardenCEmpty->name],
        'gardenSecretB' => ['id' => $gardenSecretB->id, 'name' => $gardenSecretB->name],
    ],
    'trees' => [
        'treeA1' => [
            'id' => $treeA1->id,
            'name' => $treeA1->tree_name,
            'code' => $treeA1->fresh()->tree_code,
            'qrToken' => $treeA1Qr->public_token,
        ],
        'treeA2' => [
            'id' => $treeA2->id,
            'name' => $treeA2->tree_name,
            'code' => $treeA2->fresh()->tree_code,
        ],
        'treeA3Empty' => [
            'id' => $treeA3Empty->id,
            'name' => $treeA3Empty->tree_name,
            'code' => $treeA3Empty->fresh()->tree_code,
        ],
        'treeSecretB1' => [
            'id' => $treeSecretB1->id,
            'name' => $treeSecretB1->tree_name,
            'code' => $treeSecretB1->fresh()->tree_code,
            'qrToken' => $treeSecretB1Qr->public_token,
        ],
    ],
    'harvest' => [
        'seasonA' => ['id' => $seasonA->id, 'name' => $seasonA->name],
        'sessionA' => ['id' => $sessionA->id, 'name' => $sessionA->session_name],
        'recordA1' => ['id' => $harvestRecordA1->id, 'fruitCount' => 10, 'totalWeightKg' => 25.0],
        'saleA1' => ['id' => $saleA1->id, 'referenceNo' => $saleA1->reference_no, 'totalGrossIdr' => 1500000],
    ],
    'activities' => [
        'fertId' => $fertRecord->id,
        'wateringId' => $careWatering->id,
        'measurementId' => $measurementA1->id,
    ],
];

if ($fixturesPath !== '') {
    file_put_contents($fixturesPath, json_encode($manifest, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

echo "[E2E] Seeded isolated SQLite database at {$dbDatabase}\n";
