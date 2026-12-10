<?php

namespace Tests\Feature;

use App\Models\Block;
use App\Models\DurianVariety;
use App\Models\Organization;
use App\Models\Owner;
use App\Models\Role;
use App\Models\User;
use App\Models\Village;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DraftGardenAndTerritoryCompletionTest extends TestCase
{
    use RefreshDatabase;

    protected User $petaniA;

    protected string $petaniAToken;

    protected User $petaniB;

    protected string $petaniBToken;

    protected DurianVariety $variety;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);

        $org = Organization::create(['name' => 'Org Uji Kebun Petani']);

        $petaniRole = Role::where('name', 'petani')->firstOrFail();

        $this->petaniA = User::create([
            'organization_id' => $org->id,
            'name' => 'Petani A',
            'email' => 'petani.a.flow@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->petaniA->roles()->attach($petaniRole->id);
        Owner::create([
            'user_id' => $this->petaniA->id,
            'name' => $this->petaniA->name,
            'owner_type' => 'individual',
        ]);
        $this->petaniAToken = $this->petaniA->createToken('a')->plainTextToken;

        $this->petaniB = User::create([
            'organization_id' => $org->id,
            'name' => 'Petani B',
            'email' => 'petani.b.flow@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->petaniB->roles()->attach($petaniRole->id);
        Owner::create([
            'user_id' => $this->petaniB->id,
            'name' => $this->petaniB->name,
            'owner_type' => 'individual',
        ]);
        $this->petaniBToken = $this->petaniB->createToken('b')->plainTextToken;

        $this->variety = DurianVariety::create([
            'code' => 'BWR',
            'name' => 'Bawor',
            'is_active' => true,
        ]);
    }

    public function test_create_garden_with_name_only_creates_active_garden_without_village_or_block_and_is_isolated(): void
    {
        $initialVillageCount = Village::count();
        $initialBlockCount = Block::count();

        $resA = $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->postJson('/api/v1/gardens', [
                'name' => 'Kebun Lereng A',
            ]);

        $resA->assertStatus(201)
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.is_location_complete', false)
            ->assertJsonPath('data.block_id', null)
            ->assertJsonPath('data.garden_code', null);

        $gardenId = $resA->json('data.id');
        $this->assertDatabaseHas('gardens', [
            'id' => $gardenId,
            'block_id' => null,
            'status' => 'active',
        ]);

        // No Village or Block created as a side-effect
        $this->assertSame($initialVillageCount, Village::count());
        $this->assertSame($initialBlockCount, Block::count());

        // Petani B cannot view or update Petani A's garden
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->petaniBToken)
            ->getJson("/api/v1/gardens/{$gardenId}")
            ->assertStatus(403);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->petaniBToken)
            ->putJson("/api/v1/gardens/{$gardenId}", [
                'name' => 'Dibajak',
            ])
            ->assertStatus(403);
    }

    public function test_lengkapi_data_completes_canonical_village_block_and_area_m2(): void
    {
        $createRes = $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->postJson('/api/v1/gardens', [
                'name' => 'Kebun Kecila',
            ]);

        $createRes->assertStatus(201);
        $gardenId = $createRes->json('data.id');

        // Dashboard counts the garden and flags incomplete location
        $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->getJson('/api/v1/dashboard/summary?fresh=1')
            ->assertStatus(200)
            ->assertJsonPath('data.territory.gardens_count', 1)
            ->assertJsonPath('data.territory.incomplete_location_gardens_count', 1);

        // Resolve canonical village & blocks
        $resolveRes = $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->postJson('/api/v1/territory/resolve-village-blocks', [
                'province' => 'Jawa Tengah',
                'regency' => 'Kabupaten Banyumas',
                'district' => 'Kemranjen',
                'village_name' => 'Kecila',
            ]);

        $resolveRes->assertStatus(200);
        $villageId = $resolveRes->json('data.village.id');
        $blocks = $resolveRes->json('data.blocks');
        $this->assertCount(30, $blocks);

        // Mismatched block from another village is rejected
        $otherVillage = Village::create([
            'name' => 'Alasmalang',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $otherBlock = Block::where('village_id', $otherVillage->id)->firstOrFail();

        $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->putJson("/api/v1/gardens/{$gardenId}", [
                'name' => 'Kebun Kecila',
                'province' => 'Jawa Tengah',
                'regency' => 'Kabupaten Banyumas',
                'district' => 'Kemranjen',
                'village_id' => $villageId,
                'block_id' => $otherBlock->id,
                'area_m2' => 2500,
            ])
            ->assertStatus(422);

        // Missing area_m2 is rejected
        $targetBlockId = $blocks[0]['id'];
        $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->putJson("/api/v1/gardens/{$gardenId}", [
                'name' => 'Kebun Kecila',
                'province' => 'Jawa Tengah',
                'regency' => 'Kabupaten Banyumas',
                'district' => 'Kemranjen',
                'village_id' => $villageId,
                'block_id' => $targetBlockId,
            ])
            ->assertStatus(422);

        // Complete location with valid data
        $completeRes = $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->putJson("/api/v1/gardens/{$gardenId}", [
                'name' => 'Kebun Kecila',
                'province' => 'Jawa Tengah',
                'regency' => 'Kabupaten Banyumas',
                'district' => 'Kemranjen',
                'village_id' => $villageId,
                'block_id' => $targetBlockId,
                'area_m2' => 3000,
            ]);

        $completeRes->assertStatus(200)
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.is_location_complete', true)
            ->assertJsonPath('data.block_id', $targetBlockId);

        $this->withHeader('Authorization', 'Bearer '.$this->petaniAToken)
            ->getJson('/api/v1/dashboard/summary?fresh=1')
            ->assertStatus(200)
            ->assertJsonPath('data.territory.gardens_count', 1)
            ->assertJsonPath('data.territory.incomplete_location_gardens_count', 0);
    }
}
