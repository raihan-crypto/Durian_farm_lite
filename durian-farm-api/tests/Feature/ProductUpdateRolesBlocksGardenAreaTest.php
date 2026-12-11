<?php

namespace Tests\Feature;

use App\Models\Block;
use App\Models\DurianVariety;
use App\Models\Garden;
use App\Models\Organization;
use App\Models\Owner;
use App\Models\Role;
use App\Models\Tree;
use App\Models\User;
use App\Models\Village;
use App\Services\TerritoryCodeService;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ProductUpdateRolesBlocksGardenAreaTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected string $superAdminToken;

    protected User $petani;

    protected string $petaniToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);

        $org = Organization::create(['name' => 'Perkebunan Durian Nusantara']);

        $this->superAdmin = User::create([
            'organization_id' => $org->id,
            'name' => 'Super Admin Utama',
            'email' => 'sa.update@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->superAdmin->roles()->attach(Role::where('name', 'super_admin')->firstOrFail()->id);
        $this->superAdminToken = $this->superAdmin->createToken('sa')->plainTextToken;

        $this->petani = User::create([
            'organization_id' => $org->id,
            'name' => 'Petani Banyumas',
            'email' => 'petani.update@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->petani->roles()->attach(Role::where('name', 'petani')->firstOrFail()->id);
        Owner::create([
            'user_id' => $this->petani->id,
            'name' => $this->petani->name,
            'owner_type' => 'individual',
        ]);
        $this->petaniToken = $this->petani->createToken('petani')->plainTextToken;
    }

    public function test_new_village_automatically_gets_30_blocks_01_to_30_and_backfill_is_idempotent(): void
    {
        $response = $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->postJson('/api/v1/villages', [
                'name' => 'Alasmalang',
                'district' => 'Kemranjen',
                'regency' => 'Kabupaten Banyumas',
                'province' => 'Jawa Tengah',
            ]);

        $response->assertStatus(201)
            ->assertJsonPath('data.blocks_count', 30);

        $villageId = $response->json('data.id');
        $village = Village::findOrFail($villageId);

        $blocks = Block::query()
            ->where('village_id', $village->id)
            ->orderBy('block_code')
            ->get();

        $this->assertCount(30, $blocks);
        $this->assertSame('Blok 01', $blocks->first()->name);
        $this->assertSame($village->village_code.'.01', $blocks->first()->block_code);
        $this->assertSame('Blok 30', $blocks->last()->name);
        $this->assertSame($village->village_code.'.30', $blocks->last()->block_code);

        // Idempotent backfill does not duplicate blocks
        $createdOnRepeat = app(TerritoryCodeService::class)->ensureDefaultBlocksForVillage($village);
        $this->assertSame(0, $createdOnRepeat);
        $this->assertSame(30, Block::where('village_id', $village->id)->count());

        // Simulate an older village missing blocks 28-30, then run Artisan backfill command
        Block::withTrashed()
            ->where('village_id', $village->id)
            ->whereIn('name', ['Blok 28', 'Blok 29', 'Blok 30'])
            ->forceDelete();

        $this->assertSame(27, Block::where('village_id', $village->id)->count());

        Artisan::call('durian:backfill-village-blocks', ['--all' => true]);
        $this->assertSame(30, Block::where('village_id', $village->id)->count());
    }

    public function test_petani_garden_creation_3_digit_numbering_auto_from_100_uniqueness_and_area_m2(): void
    {
        $village = Village::create([
            'name' => 'Desa Pageralang',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $block = Block::where('village_id', $village->id)->orderBy('block_code')->firstOrFail();

        // 1. Petani creates garden with manual number "27" -> normalized to "027", no lat/lng/luas needed
        $manualResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Manual 27',
                'garden_code' => '27',
            ]);

        $manualResp->assertStatus(201)
            ->assertJsonPath('data.garden_code', '027')
            ->assertJsonPath('data.area_m2', null)
            ->assertJsonPath('data.latitude', null)
            ->assertJsonPath('data.longitude', null);

        $manualGardenId = $manualResp->json('data.id');

        // 2. Duplicate manual number in the same block is rejected (both "27" and "027")
        $dupResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Duplikat 27',
                'garden_code' => '027',
            ]);
        $dupResp->assertStatus(422)
            ->assertJsonValidationErrors(['garden_code']);

        // 3. Auto-generated garden number starts at 100 when omitted
        $auto1 = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Otomatis Pertama',
            ]);
        $auto1->assertStatus(201)
            ->assertJsonPath('data.garden_code', '100');

        // Manually claim 101 so the next auto number skips to 102
        $manual101 = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Manual 101',
                'garden_code' => '101',
            ]);
        $manual101->assertStatus(201)
            ->assertJsonPath('data.garden_code', '101');

        $auto2 = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Otomatis Kedua',
            ]);
        $auto2->assertStatus(201)
            ->assertJsonPath('data.garden_code', '102');

        // 4. Post-creation completion updates area_m2 and patokan/deskripsi
        $updateResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->putJson("/api/v1/gardens/{$manualGardenId}", [
                'block_id' => $block->id,
                'name' => 'Kebun Manual 27',
                'garden_code' => '027',
                'area_m2' => 2500,
                'address' => 'Dekat jembatan timur desa',
                'description' => 'Kebun durian Bawor siap panen',
            ]);

        $updateResp->assertStatus(200)
            ->assertJsonPath('data.area_m2', 2500)
            ->assertJsonPath('data.area_hectares', 0.25)
            ->assertJsonPath('data.address', 'Dekat jembatan timur desa');

        // 5. Legacy hectare conversion: 1 ha = 10.000 m²
        $legacyGarden = Garden::create([
            'block_id' => $block->id,
            'name' => 'Kebun Konversi Ha',
            'area_hectares' => 1.5,
        ]);
        $this->assertEquals(15000.0, (float) $legacyGarden->area_m2);

        // 6. Tree code format is [KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]
        $variety = DurianVariety::create(['code' => 'BW', 'name' => 'Bawor', 'is_active' => true]);
        $tree = Tree::create([
            'garden_id' => $manualGardenId,
            'variety_id' => $variety->id,
            'tree_code' => 'BW-001',
            'status' => 'active',
        ]);
        $this->assertSame("{$village->village_code}-01-001-BW", $tree->tree_identity_number);
    }

    public function test_backend_enforces_super_admin_only_on_master_endpoints_while_allowing_petani_scoped_workflows(): void
    {
        $village = Village::create(['name' => 'Desa Sibalung', 'district' => 'Kemranjen']);
        $block = Block::where('village_id', $village->id)->orderBy('block_code')->firstOrFail();
        $variety = DurianVariety::create(['code' => 'MK', 'name' => 'Musang King', 'is_active' => true]);

        // Petani is strictly blocked (403) from master Desa, Blok, Petani, Varietas, and QR Batch endpoints
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/villages')->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson("/api/v1/villages/{$village->id}")->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/villages/reference-catalog')->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/villages', ['name' => 'Desa Ilegal'])->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/blocks')->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson("/api/v1/blocks/{$block->id}")->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/blocks', ['village_id' => $village->id, 'name' => 'Blok Ilegal'])->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/owners')->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/farmers')->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/durian-varieties')->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson("/api/v1/durian-varieties/{$variety->id}")->assertStatus(403);
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/durian-varieties', ['name' => 'Varietas Ilegal'])->assertStatus(403);

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/trees/qr-codes/batch', ['mode' => 'ensure'])->assertStatus(403);

        // Petani STILL can load registration options (Desa + Blok 01-30), variety options for trees, create garden & tree, and view single-tree QR
        $optionsResp = $this->getJson('/api/v1/public/registration-options');
        $optionsResp->assertStatus(200);
        $this->assertCount(30, $optionsResp->json('data.blocks'));

        $varietyOpts = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/trees/varieties');
        $varietyOpts->assertStatus(200)
            ->assertJsonPath('data.items.0.id', $variety->id);

        $gardenResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Sah Petani',
            ]);
        $gardenResp->assertStatus(201);
        $gardenId = $gardenResp->json('data.id');

        $treeResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/trees', [
                'garden_id' => $gardenId,
                'variety_id' => $variety->id,
                'tree_code' => 'MK-001',
                'tree_name' => 'Pohon MK 1',
            ]);
        $treeResp->assertStatus(201);
        $treeId = $treeResp->json('data.id');

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson("/api/v1/trees/{$treeId}/qr-code")
            ->assertStatus(200);

        // Super Admin retains full access to all master endpoints
        auth()->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/villages')->assertStatus(200);
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/blocks')->assertStatus(200);
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/owners')->assertStatus(200);
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/durian-varieties')->assertStatus(200);
    }

    public function test_petani_has_scoped_sync_access_without_global_logs_or_other_farmers_data(): void
    {
        $village = Village::create(['name' => 'Desa Sync Petani', 'district' => 'Kemranjen']);
        $block = Block::where('village_id', $village->id)->orderBy('block_code')->firstOrFail();
        $variety = DurianVariety::create(['code' => 'BW', 'name' => 'Bawor', 'is_active' => true]);

        // Petani 1's own garden + tree
        $ownGardenResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Milik Petani 1',
            ]);
        $ownGardenResp->assertStatus(201);
        $ownGardenId = $ownGardenResp->json('data.id');

        $ownTree = Tree::create([
            'garden_id' => $ownGardenId,
            'variety_id' => $variety->id,
            'tree_code' => 'P1-001',
            'status' => 'active',
        ]);

        // Another farmer's garden + tree + sync log
        $otherPetani = User::create([
            'organization_id' => $this->petani->organization_id,
            'name' => 'Petani Lain',
            'email' => 'petani.lain.sync@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $otherPetani->roles()->attach(Role::where('name', 'petani')->firstOrFail()->id);
        $otherOwner = Owner::create(['user_id' => $otherPetani->id, 'name' => 'Petani Lain', 'owner_type' => 'individual']);
        $otherGarden = Garden::create(['block_id' => $block->id, 'name' => 'Kebun Petani Lain']);
        \App\Models\GardenOwner::create([
            'garden_id' => $otherGarden->id,
            'owner_id' => $otherOwner->id,
            'ownership_percentage' => 100,
        ]);
        $otherTree = Tree::create([
            'garden_id' => $otherGarden->id,
            'variety_id' => $variety->id,
            'tree_code' => 'P2-001',
            'status' => 'active',
        ]);
        \App\Models\SyncLog::create([
            'user_id' => $otherPetani->id,
            'device_identifier' => 'other-device-1',
            'client_transaction_id' => (string) \Illuminate\Support\Str::uuid(),
            'entity_type' => 'tree_measurement',
            'entity_id' => $otherTree->id,
            'operation' => 'create',
            'sync_status' => 'success',
            'synced_at' => now(),
        ]);

        // 1. /auth/me confirms sync.access is granted to Petani
        auth()->forgetGuards();
        $meResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/auth/me');
        $meResp->assertOk();
        $this->assertContains('sync.access', $meResp->json('data.permissions'));

        // 2. /sync/bootstrap returns ONLY Petani 1's own garden & tree
        $bootResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/sync/bootstrap');
        $bootResp->assertOk();
        $bootGardenIds = collect($bootResp->json('data.gardens'))->pluck('id')->all();
        $bootTreeIds = collect($bootResp->json('data.trees'))->pluck('id')->all();
        $this->assertContains($ownGardenId, $bootGardenIds);
        $this->assertNotContains($otherGarden->id, $bootGardenIds);
        $this->assertContains($ownTree->id, $bootTreeIds);
        $this->assertNotContains($otherTree->id, $bootTreeIds);

        // 3. /sync/push rejects operations targeting another Petani's tree
        $pushResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/sync/push', [
                'device_identifier' => 'petani-web-1',
                'operations' => [[
                    'client_transaction_id' => (string) \Illuminate\Support\Str::uuid(),
                    'entity_type' => 'tree_measurement',
                    'entity_id' => (string) \Illuminate\Support\Str::uuid(),
                    'operation' => 'create',
                    'payload' => [
                        'tree_id' => $otherTree->id,
                        'measured_at' => now()->toDateString(),
                        'height_m' => 4.2,
                    ],
                ]],
            ]);
        $pushResp->assertOk();
        $this->assertSame(0, $pushResp->json('data.summary.success') ?? $pushResp->json('data.summary.synced') ?? 0);
        $this->assertGreaterThanOrEqual(1, ($pushResp->json('data.summary.failed') ?? 0) + ($pushResp->json('data.summary.conflict') ?? 0));

        // 4. /sync/logs NEVER exposes other Petani's logs even when ?user_id= is passed
        $logsResp = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/sync/logs?user_id='.$otherPetani->id);
        $logsResp->assertOk();
        $logUserIds = collect($logsResp->json('data.items'))->pluck('user_id')->unique()->all();
        $this->assertNotContains($otherPetani->id, $logUserIds);
    }
}
