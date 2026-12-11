<?php

namespace Tests\Feature;

use App\Models\Block;
use App\Models\Garden;
use App\Models\Role;
use App\Models\TerritoryReference;
use App\Models\User;
use App\Models\Village;
use App\Services\TerritoryCatalogService;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class NationalTerritoryCatalogAndOperationalFilterTest extends TestCase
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

        $this->superAdmin = User::create([
            'name' => 'SA Katalog',
            'email' => 'sa.catalog@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->superAdmin->roles()->attach(Role::where('name', 'super_admin')->firstOrFail()->id);
        $this->superAdminToken = $this->superAdmin->createToken('sa')->plainTextToken;

        $this->petani = User::create([
            'name' => 'Petani Katalog',
            'email' => 'petani.catalog@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->petani->roles()->attach(Role::where('name', 'petani')->firstOrFail()->id);
        $this->petaniToken = $this->petani->createToken('petani')->plainTextToken;
    }

    public function test_paginated_territory_catalog_and_idempotent_import_do_not_create_empty_blocks(): void
    {
        $catalogService = app(TerritoryCatalogService::class);
        $catalogService->ensureBaselineSeeded();

        // Import another province & a village with the same name ("Sukamaju") in two different districts
        $rows = [
            ['level' => 'province', 'code' => '32', 'parent_code' => null, 'name' => 'Jawa Barat'],
            ['level' => 'regency', 'code' => '32.02', 'parent_code' => '32', 'name' => 'Kabupaten Sukabumi'],
            ['level' => 'district', 'code' => '32.02.01', 'parent_code' => '32.02', 'name' => 'Cibadak'],
            ['level' => 'village', 'code' => '32.02.01.01', 'parent_code' => '32.02.01', 'name' => 'Sukamaju'],
            ['level' => 'district', 'code' => '32.02.02', 'parent_code' => '32.02', 'name' => 'Cikembar'],
            ['level' => 'village', 'code' => '32.02.02.01', 'parent_code' => '32.02.02', 'name' => 'Sukamaju'],
        ];

        $import1 = $catalogService->importRows($rows, 'Kemendagri Test', 'v1', '2025-01-01');
        $this->assertSame(6, $import1['inserted']);
        $this->assertSame(0, Village::count());
        $this->assertSame(0, Block::count());

        $sukamajuIdBefore = TerritoryReference::where('code', '32.02.01.01')->value('id');
        $import2 = $catalogService->importRows($rows, 'Kemendagri Test', 'v2', '2025-06-01');
        $this->assertSame(0, $import2['inserted']);
        $this->assertSame(6, $import2['updated']);
        $this->assertSame($sukamajuIdBefore, TerritoryReference::where('code', '32.02.01.01')->value('id'));

        // Petani queries level-by-level (not full catalog)
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/territory/catalog?level=province&search=Barat')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.code', '32');

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/territory/catalog?level=village&parent_code=32.02.01')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.code', '32.02.01.01');

        // Resolving Sukamaju in Cibadak lazily creates only that Village and its 30 blocks
        $resolveRes = $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/territory/resolve-village-blocks', [
                'reference_code' => '32.02.01.01',
                'province' => 'Jawa Barat',
                'regency' => 'Kabupaten Sukabumi',
                'district' => 'Cibadak',
                'village_name' => 'Sukamaju',
            ]);

        $resolveRes->assertStatus(200)
            ->assertJsonCount(30, 'data.blocks');
        $this->assertSame(1, Village::count());
        $this->assertSame(30, Block::count());
    }

    public function test_admin_operational_lists_show_only_villages_and_blocks_with_non_deleted_gardens(): void
    {
        $unusedVillage = Village::create([
            'name' => 'Desa Kosong',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);

        $activeVillage = Village::create([
            'name' => 'Desa Terpakai',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $usedBlock = Block::where('village_id', $activeVillage->id)->orderBy('block_code')->firstOrFail();

        // Initially no gardens -> both operational lists are empty
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/villages')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');

        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/blocks')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');

        // Attach a garden to $usedBlock
        $garden = Garden::create([
            'block_id' => $usedBlock->id,
            'name' => 'Kebun Operasional 1',
            'status' => 'active',
        ]);

        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/villages')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.id', $activeVillage->id);

        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/blocks')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.id', $usedBlock->id);

        // Backfill command only processes operational villages (not $unusedVillage)
        Block::withTrashed()->where('village_id', $unusedVillage->id)->forceDelete();
        Artisan::call('durian:backfill-village-blocks');
        $this->assertSame(0, Block::where('village_id', $unusedVillage->id)->count());

        // Soft-deleting the garden removes the block & village from operational lists
        $garden->delete();

        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/villages')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');

        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/blocks')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');
    }

    public function test_catalog_search_by_name_excludes_codes_and_returns_administrative_path(): void
    {
        $catalog = app(TerritoryCatalogService::class);
        $catalog->importRows([
            ['level' => 'province', 'code' => '11', 'parent_code' => null, 'name' => 'Aceh'],
            ['level' => 'regency', 'code' => '11.05', 'parent_code' => '11', 'name' => 'Kabupaten Aceh Barat'],
            ['level' => 'district', 'code' => '11.05.07', 'parent_code' => '11.05', 'name' => 'Arongan Lambalek'],
            ['level' => 'village', 'code' => '11.05.07.2001', 'parent_code' => '11.05.07', 'name' => 'Alue Bagok'],
        ], 'test', '2025.1');

        // search_by=name must match name and NOT match code
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/territory/catalog?level=village&parent_code=11.05.07&search=Alue&search_by=name')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.name', 'Alue Bagok')
            ->assertJsonPath('data.items.0.administrative_path', 'Kecamatan Arongan Lambalek · Kabupaten Aceh Barat · Provinsi Aceh');

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/territory/catalog?level=village&parent_code=11.05.07&search=2001&search_by=name')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');
    }

    public function test_operational_filter_options_only_return_used_territories_in_scope_and_update_on_delete_restore(): void
    {
        $usedVillage = Village::create([
            'name' => 'Desa Terpakai',
            'district' => 'Kecamatan Terpakai',
            'regency' => 'Kabupaten Terpakai',
            'province' => 'Provinsi Terpakai',
        ]);
        $unusedVillage = Village::create([
            'name' => 'Desa Kosong',
            'district' => 'Kecamatan Kosong',
            'regency' => 'Kabupaten Kosong',
            'province' => 'Provinsi Kosong',
        ]);
        $usedBlock = Block::create(['village_id' => $usedVillage->id, 'name' => 'Blok Terpakai']);

        $garden = Garden::create([
            'block_id' => $usedBlock->id,
            'name' => 'Kebun Terpakai',
            'status' => 'active',
        ]);
        // Incomplete-location garden must not add territory filter options
        Garden::create([
            'block_id' => null,
            'name' => 'Kebun Belum Lengkap',
            'status' => 'active',
        ]);

        // Super Admin sees only Provinsi Terpakai, Desa Terpakai, Blok Terpakai (never empty Blok 01 or Desa Kosong)
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/territory/operational-options?level=province')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.name', 'Provinsi Terpakai');

        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/territory/operational-options?level=block')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.id', $usedBlock->id);

        // Petani without garden in this territory sees 0 options
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/territory/operational-options?level=province')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');

        // Soft-deleting the garden removes its territory from operational options; restoring brings it back
        $garden->delete();
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/territory/operational-options?level=province')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data.items');

        $garden->restore();
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->superAdminToken)
            ->getJson('/api/v1/territory/operational-options?level=province')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items');
    }
}
