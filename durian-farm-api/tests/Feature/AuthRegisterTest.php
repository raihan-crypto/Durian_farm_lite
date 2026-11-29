<?php

namespace Tests\Feature;

use App\Models\Block;
use App\Models\Organization;
use App\Models\User;
use App\Models\Village;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthRegisterTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);
        Organization::create(['name' => 'PT Perkebunan Durian Nusantara']);
    }

    public function test_public_registration_options_returns_villages_blocks_and_allowed_roles(): void
    {
        $village = Village::create([
            'name' => 'Desa Cikidang',
            'district' => 'Cikidang',
            'regency' => 'Sukabumi',
            'province' => 'Jawa Barat',
        ]);
        Block::create([
            'village_id' => $village->id,
            'name' => 'Blok A',
            'approval_status' => 'approved',
        ]);

        $response = $this->getJson('/api/v1/public/registration-options');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonCount(1, 'data.villages')
            ->assertJsonCount(31, 'data.blocks')
            ->assertJsonCount(1, 'data.roles')
            ->assertJsonPath('data.roles.0.value', 'petani');
    }

    public function test_owner_can_register_with_new_village_block_and_garden_and_access_dashboard(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'H. Ahmad Pemilik',
            'email' => 'ahmad.owner@durianfarm.test',
            'phone' => '081234567890',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'owner',
            'owner_type' => 'individual',
            'address' => 'Jl. Kebun Durian No. 10',
            'village' => [
                'name' => 'Desa Kemranjen',
                'district' => 'Kemranjen',
                'regency' => 'Banyumas',
                'province' => 'Jawa Tengah',
            ],
            'block' => [
                'name' => 'Blok Utara',
                'area_hectares' => 3.5,
            ],
            'garden' => [
                'name' => 'Kebun Bawor Sejahtera',
                'area_hectares' => 2.25,
                'address' => 'RT 02 RW 01',
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.email', 'ahmad.owner@durianfarm.test')
            ->assertJsonPath('data.roles.0', 'petani');

        $token = $response->json('data.token');
        $this->assertNotEmpty($token);

        // Owner dashboard immediately reflects their new Village, Block, and Garden
        $this->withToken($token)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.territory.villages_count', 1)
            ->assertJsonPath('data.territory.blocks_count', 1)
            ->assertJsonPath('data.territory.gardens_count', 1);

        // Owner can see their garden via /api/v1/gardens
        $this->withToken($token)
            ->getJson('/api/v1/gardens')
            ->assertOk()
            ->assertJsonPath('data.pagination.total', 1)
            ->assertJsonPath('data.items.0.name', 'Kebun Bawor Sejahtera');
    }

    public function test_owner_can_register_using_existing_village_and_block(): void
    {
        $village = Village::create([
            'name' => 'Desa Alasmalang',
            'district' => 'Kemranjen',
            'regency' => 'Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $block = Block::create([
            'village_id' => $village->id,
            'name' => 'Blok Tengah',
            'approval_status' => 'approved',
        ]);

        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Ibu Siti',
            'email' => 'siti.owner@durianfarm.test',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'owner',
            'village_id' => $village->id,
            'block_id' => $block->id,
            'garden' => [
                'name' => 'Kebun Musang King Siti',
                'area_hectares' => 1.5,
            ],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.onboarding.village_id', $village->id)
            ->assertJsonPath('data.onboarding.block_id', $block->id);
    }

    public function test_public_registration_rejects_privileged_and_out_of_scope_roles(): void
    {
        foreach (['admin', 'super_admin', 'tenaga_kerja', 'pemerintah_desa'] as $forbiddenRole) {
            $this->postJson('/api/v1/auth/register', [
                'name' => 'Attacker',
                'email' => "{$forbiddenRole}@evil.test",
                'password' => 'Password123!',
                'password_confirmation' => 'Password123!',
                'role' => $forbiddenRole,
            ])->assertUnprocessable()
                ->assertJsonValidationErrors(['role']);
        }

        $this->assertDatabaseMissing('users', ['email' => 'admin@evil.test']);
        $this->assertDatabaseMissing('users', ['email' => 'super_admin@evil.test']);
        $this->assertDatabaseMissing('users', ['email' => 'tenaga_kerja@evil.test']);
        $this->assertDatabaseMissing('users', ['email' => 'pemerintah_desa@evil.test']);
    }

    public function test_owner_can_register_account_first_without_location_then_register_garden_from_dashboard(): void
    {
        $village = Village::create([
            'name' => 'Desa Kemranjen',
            'district' => 'Kemranjen',
            'regency' => 'Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $block = Block::create([
            'village_id' => $village->id,
            'name' => 'Blok Utara',
            'approval_status' => 'approved',
        ]);

        // 1. Account-first registration without village/block/garden
        $regResponse = $this->postJson('/api/v1/auth/register', [
            'name' => 'Pemilik Baru',
            'email' => 'owner.accountfirst@durianfarm.test',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'owner',
        ]);

        $regResponse->assertCreated()
            ->assertJsonPath('data.onboarding.garden_id', null);

        $token = $regResponse->json('data.token');

        // 2. Dashboard initially reports 0 gardens (kebun belum didaftarkan)
        $this->withToken($token)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.territory.gardens_count', 0);

        // 3. Owner registers their garden from Dashboard via POST /api/v1/gardens
        $gardenRes = $this->withToken($token)
            ->postJson('/api/v1/gardens', [
                'block_id' => $block->id,
                'name' => 'Kebun Pertama Owner',
            ]);

        $gardenRes->assertCreated()
            ->assertJsonPath('data.name', 'Kebun Pertama Owner');

        $gardenId = $gardenRes->json('data.id');

        // 4. Owner now sees their garden in list & detail
        $this->withToken($token)
            ->getJson('/api/v1/gardens')
            ->assertOk()
            ->assertJsonPath('data.pagination.total', 1)
            ->assertJsonPath('data.items.0.id', $gardenId);

        $this->withToken($token)
            ->getJson("/api/v1/gardens/{$gardenId}")
            ->assertOk()
            ->assertJsonPath('data.name', 'Kebun Pertama Owner');

        // 5. Another owner cannot view Owner A's garden
        $otherReg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Pemilik Lain',
            'email' => 'owner.other@durianfarm.test',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'owner',
        ])->assertCreated();

        // Reset cached Sanctum guard before switching to a different bearer token in the same test
        $this->app['auth']->forgetGuards();

        $this->withToken($otherReg->json('data.token'))
            ->getJson("/api/v1/gardens/{$gardenId}")
            ->assertForbidden();
    }

    public function test_petani_registration_creates_owner_profile_without_requiring_role_field(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Budi Petani',
            'email' => 'budi.petani@durianfarm.test',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'role' => 'petani',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.roles.0', 'petani');

        $user = User::where('email', 'budi.petani@durianfarm.test')->firstOrFail();
        $this->assertNotNull($user->ownerProfile);
    }
}
