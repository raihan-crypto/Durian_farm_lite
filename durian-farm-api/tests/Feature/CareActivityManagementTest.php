<?php

namespace Tests\Feature;

use App\Models\AgriculturalProduct;
use App\Models\Block;
use App\Models\DurianVariety;
use App\Models\Farmer;
use App\Models\Garden;
use App\Models\GardenFarmer;
use App\Models\Organization;
use App\Models\ProductCategory;
use App\Models\Role;
use App\Models\Tree;
use App\Models\User;
use App\Models\Village;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class CareActivityManagementTest extends TestCase
{
    use RefreshDatabase;

    protected Organization $org;

    protected Garden $gardenA;

    protected Garden $gardenB;

    protected Tree $treeA;

    protected Tree $treeB;

    protected AgriculturalProduct $fertilizer;

    protected string $petaniToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);

        $this->org = Organization::create([
            'name' => 'Koperasi Durian Care',
            'code' => 'KDC-01',
            'is_active' => true,
        ]);

        $village = Village::create([
            'organization_id' => $this->org->id,
            'name' => 'Desa Alasmalang',
            'district' => 'Kemranjen',
            'regency' => 'Banyumas',
            'province' => 'Jawa Tengah',
        ]);

        $block = $village->blocks()->orderBy('block_code')->firstOrFail();

        $this->gardenA = Garden::create([
            'block_id' => $block->id,
            'name' => 'Kebun A',
            'garden_code' => '001',
            'status' => 'active',
        ]);

        $this->gardenB = Garden::create([
            'block_id' => $block->id,
            'name' => 'Kebun B',
            'garden_code' => '002',
            'status' => 'active',
        ]);

        $variety = DurianVariety::create([
            'organization_id' => $this->org->id,
            'name' => 'Bawor',
            'code' => 'BW',
            'is_active' => true,
        ]);

        $this->treeA = Tree::create([
            'garden_id' => $this->gardenA->id,
            'variety_id' => $variety->id,
            'tree_code' => 'A-001',
            'tree_name' => 'Bawor A1',
            'status' => 'active',
        ]);

        $this->treeB = Tree::create([
            'garden_id' => $this->gardenB->id,
            'variety_id' => $variety->id,
            'tree_code' => 'B-001',
            'tree_name' => 'Bawor B1',
            'status' => 'active',
        ]);

        $category = ProductCategory::create([
            'organization_id' => $this->org->id,
            'name' => 'Pupuk NPK',
        ]);

        $this->fertilizer = AgriculturalProduct::create([
            'organization_id' => $this->org->id,
            'category_id' => $category->id,
            'name' => 'NPK Mutiara 16-16-16',
            'unit' => 'gram',
            'is_active' => true,
        ]);

        $petaniRole = Role::where('name', 'petani')->firstOrFail();
        $petaniUser = User::create([
            'organization_id' => $this->org->id,
            'name' => 'Petani Care',
            'email' => 'petani.care@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $petaniUser->roles()->attach($petaniRole->id);

        $farmer = Farmer::create([
            'organization_id' => $this->org->id,
            'user_id' => $petaniUser->id,
            'name' => 'Petani Care',
            'is_active' => true,
        ]);
        GardenFarmer::create([
            'garden_id' => $this->gardenA->id,
            'farmer_id' => $farmer->id,
            'is_active' => true,
        ]);

        $this->petaniToken = $petaniUser->createToken('petani-care')->plainTextToken;
    }

    public function test_petani_can_record_and_filter_watering_fertilization_and_pruning_by_garden_or_tree(): void
    {
        // 1. Watering per garden
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/care-activities', [
                'activity_type' => 'watering',
                'target_type' => 'garden',
                'garden_id' => $this->gardenA->id,
                'activity_date' => now()->subDay()->toDateString(),
                'method' => 'drip',
                'amount' => 120,
                'unit' => 'liter',
                'notes' => 'Siram pagi blok utara',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.activity_type', 'watering')
            ->assertJsonPath('data.target_type', 'garden')
            ->assertJsonPath('data.tree_id', null);

        // 2. Pruning per tree
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/care-activities', [
                'activity_type' => 'pruning',
                'target_type' => 'tree',
                'garden_id' => $this->gardenA->id,
                'tree_id' => $this->treeA->id,
                'activity_date' => now()->toDateString(),
                'method' => 'sanitasi',
                'notes' => 'Buang cabang kering',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.activity_type', 'pruning')
            ->assertJsonPath('data.target_type', 'tree')
            ->assertJsonPath('data.tree_id', $this->treeA->id);

        // 3. Fertilization per garden with product item
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/care-activities', [
                'activity_type' => 'fertilization',
                'target_type' => 'garden',
                'garden_id' => $this->gardenA->id,
                'activity_date' => now()->toDateString(),
                'method' => 'tabur',
                'items' => [
                    [
                        'product_id' => $this->fertilizer->id,
                        'quantity' => 500,
                        'unit' => 'gram',
                    ],
                ],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.activity_type', 'fertilization')
            ->assertJsonCount(1, 'data.items');

        // 4. Filter by activity_type & target_type
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/care-activities?activity_type=watering&target_type=garden')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items');

        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson('/api/v1/care-activities?activity_type=pruning&target_type=tree&search=Bawor')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items');

        // 5. Tree history includes per-tree pruning care activity
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->getJson("/api/v1/trees/{$this->treeA->id}/history")
            ->assertStatus(200)
            ->assertJsonFragment(['type' => 'pruning']);
    }

    public function test_care_activity_enforces_garden_scope_and_target_validation(): void
    {
        // Forbidden on another farmer's garden
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/care-activities', [
                'activity_type' => 'watering',
                'target_type' => 'garden',
                'garden_id' => $this->gardenB->id,
                'activity_date' => now()->toDateString(),
            ])
            ->assertStatus(403);

        // Rejects tree_id from different garden
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/care-activities', [
                'activity_type' => 'pruning',
                'target_type' => 'tree',
                'garden_id' => $this->gardenA->id,
                'tree_id' => $this->treeB->id,
                'activity_date' => now()->toDateString(),
            ])
            ->assertStatus(422);

        // Rejects tree_id when target_type is garden
        $this->withHeader('Authorization', 'Bearer '.$this->petaniToken)
            ->postJson('/api/v1/care-activities', [
                'activity_type' => 'watering',
                'target_type' => 'garden',
                'garden_id' => $this->gardenA->id,
                'tree_id' => $this->treeA->id,
                'activity_date' => now()->toDateString(),
            ])
            ->assertStatus(422);
    }
}
