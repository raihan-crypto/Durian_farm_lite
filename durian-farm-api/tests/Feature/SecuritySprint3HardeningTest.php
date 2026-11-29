<?php

namespace Tests\Feature;

use App\Filament\Pages\TrashBin;
use App\Filament\Resources\HarvestSeasons\HarvestSeasonResource;
use App\Filament\Resources\Owners\OwnerResource as FilamentOwnerResource;
use App\Models\AuditLog;
use App\Models\Block;
use App\Models\Garden;
use App\Models\GardenOwner;
use App\Models\HarvestSeason;
use App\Models\Owner;
use App\Models\Role;
use App\Models\User;
use App\Models\Village;
use Database\Seeders\RbacSeeder;
use Filament\Notifications\Notification;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Livewire\Livewire;
use RuntimeException;
use Tests\TestCase;

class SecuritySprint3HardeningTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);
    }

    public function test_sec01_petani_cannot_view_unrelated_owners(): void
    {
        $village = Village::create(['name' => 'Desa A', 'district' => 'Kemranjen', 'regency' => 'Banyumas', 'province' => 'Jawa Tengah']);
        $block = Block::create(['village_id' => $village->id, 'name' => 'Blok 1']);
        $gardenA = Garden::create(['block_id' => $block->id, 'name' => 'Kebun A']);
        $gardenB = Garden::create(['block_id' => $block->id, 'name' => 'Kebun B']);

        $petaniUser = User::create([
            'name' => 'Petani A',
            'email' => 'petani-a@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $petaniUser->roles()->attach(Role::where('name', 'petani')->first()->id);

        $ownerA = Owner::create(['user_id' => $petaniUser->id, 'name' => 'Owner A', 'owner_type' => 'individual']);
        $ownerB = Owner::create(['name' => 'Owner B Private', 'phone' => '08123456789', 'owner_type' => 'individual']);

        GardenOwner::create(['garden_id' => $gardenA->id, 'owner_id' => $ownerA->id, 'ownership_percentage' => 100]);
        GardenOwner::create(['garden_id' => $gardenB->id, 'owner_id' => $ownerB->id, 'ownership_percentage' => 100]);

        $token = $petaniUser->createToken('test')->plainTextToken;

        // Petani is strictly denied access to master Petani (/owners) endpoints (Super Admin only)
        $this->withToken($token)->getJson('/api/v1/owners')->assertForbidden();
        $this->withToken($token)->getJson("/api/v1/owners/{$ownerB->id}")->assertForbidden();
        $this->withToken($token)->getJson("/api/v1/owners/{$ownerA->id}")->assertForbidden();
    }

    public function test_sec03_deactivated_user_is_blocked_and_tokens_revoked(): void
    {
        $admin = User::create([
            'name' => 'Admin',
            'email' => 'admin-sec03@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $admin->roles()->attach(Role::where('name', 'admin')->first()->id);

        $worker = User::create([
            'name' => 'Worker',
            'email' => 'worker-sec03@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $worker->roles()->attach(Role::where('name', 'tenaga_kerja')->first()->id);

        $workerToken = $worker->createToken('mobile')->plainTextToken;
        $adminToken = $admin->createToken('admin')->plainTextToken;

        $this->withToken($workerToken)->getJson('/api/v1/auth/me')->assertOk();

        // Reset cached Sanctum guard user in test process before switching Bearer token
        $this->app['auth']->forgetGuards();

        // Deactivate via UserController::destroy -> must revoke active tokens
        $this->withToken($adminToken)->deleteJson("/api/v1/users/{$worker->id}")->assertOk();
        $this->assertDatabaseCount('personal_access_tokens', 1); // only admin token remains

        // Even with actingAs on an inactive user, EnsureUserIsActive blocks /auth/me & /dashboard/summary
        $worker->refresh();
        $this->actingAs($worker, 'sanctum')->getJson('/api/v1/auth/me')->assertForbidden();
        $this->actingAs($worker, 'sanctum')->getJson('/api/v1/dashboard/summary')->assertForbidden();
    }

    public function test_sec04_prune_soft_deleted_user_excludes_password_from_audit_log(): void
    {
        $user = User::create([
            'name' => 'Deleted User',
            'email' => 'deleted-sec04@example.test',
            'password' => Hash::make('SecretPassword123!'),
            'is_active' => false,
        ]);
        $user->delete();
        User::withTrashed()->where('id', $user->id)->update(['deleted_at' => now()->subDays(45)]);

        Artisan::call('durian:prune-soft-deleted', ['--days' => 30]);

        $pruneLog = AuditLog::where('action', 'pruned')
            ->where('table_name', 'users')
            ->where('record_id', $user->id)
            ->first();

        $this->assertNotNull($pruneLog);
        $this->assertArrayNotHasKey('password', $pruneLog->old_values ?? []);
        $this->assertArrayNotHasKey('remember_token', $pruneLog->old_values ?? []);
    }

    public function test_sec05_user_and_organization_per_page_is_clamped_to_100(): void
    {
        $superAdmin = User::create([
            'name' => 'Super',
            'email' => 'super-sec05@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $superAdmin->roles()->attach(Role::where('name', 'super_admin')->first()->id);
        $token = $superAdmin->createToken('test')->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/users?per_page=99999')
            ->assertOk()
            ->assertJsonPath('data.pagination.per_page', 100);

        $this->withToken($token)->getJson('/api/v1/organizations?per_page=99999')
            ->assertOk()
            ->assertJsonPath('data.pagination.per_page', 100);
    }

    public function test_sec07_pemerintah_desa_without_village_id_cannot_submit_block(): void
    {
        $village = Village::create(['name' => 'Desa X', 'district' => 'Kemranjen', 'regency' => 'Banyumas', 'province' => 'Jawa Tengah']);

        $desaUser = User::create([
            'name' => 'Desa Unbound',
            'email' => 'desa-unbound@example.test',
            'password' => Hash::make('Password123!'),
            'village_id' => null,
            'is_active' => true,
        ]);
        $desaUser->roles()->attach(Role::where('name', 'pemerintah_desa')->first()->id);

        $this->actingAs($desaUser, 'sanctum')
            ->postJson('/api/v1/blocks', [
                'village_id' => $village->id,
                'name' => 'Blok Ilegal',
            ])
            ->assertForbidden();
    }

    public function test_sec02_protected_api_routes_enforce_rate_limiting_and_return_429(): void
    {
        $user = User::create([
            'name' => 'Rate Limit User',
            'email' => 'ratelimit-sec02@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $user->roles()->attach(Role::where('name', 'admin')->first()->id);
        $token = $user->createToken('sec02-test')->plainTextToken;

        // 1. Verify real throttle:api middleware headers on protected endpoint (default 120/min)
        $firstResponse = $this->withToken($token)->getJson('/api/v1/auth/me');
        $firstResponse->assertOk();
        $firstResponse->assertHeader('X-RateLimit-Limit', '120');
        $this->assertNotNull($firstResponse->headers->get('X-RateLimit-Remaining'));

        // 2. Deterministically verify HTTP 429 enforcement without sending 120+ requests
        $originalLimiter = RateLimiter::limiter('api');
        $burstKey = 'sec02-deterministic-burst-key';
        RateLimiter::clear($burstKey);

        try {
            RateLimiter::for('api', fn () => Limit::perMinute(2)->by($burstKey));

            $this->withToken($token)->getJson('/api/v1/auth/me')
                ->assertOk()
                ->assertHeader('X-RateLimit-Limit', '2')
                ->assertHeader('X-RateLimit-Remaining', '1');

            $this->withToken($token)->getJson('/api/v1/auth/me')
                ->assertOk()
                ->assertHeader('X-RateLimit-Remaining', '0');

            $this->withToken($token)->getJson('/api/v1/auth/me')
                ->assertStatus(429);
        } finally {
            RateLimiter::clear($burstKey);
            if ($originalLimiter !== null) {
                RateLimiter::for('api', $originalLimiter);
            }
        }
    }

    public function test_sec03_updating_user_is_active_false_revokes_tokens(): void
    {
        $admin = User::create([
            'name' => 'Admin Update',
            'email' => 'admin-update-sec03@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $admin->roles()->attach(Role::where('name', 'admin')->first()->id);

        $worker = User::create([
            'name' => 'Worker Update',
            'email' => 'worker-update-sec03@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $worker->roles()->attach(Role::where('name', 'tenaga_kerja')->first()->id);

        $worker->createToken('mobile-session-1');
        $worker->createToken('mobile-session-2');
        $this->assertSame(2, $worker->tokens()->count());

        $adminToken = $admin->createToken('admin-session')->plainTextToken;

        $this->withToken($adminToken)
            ->putJson("/api/v1/users/{$worker->id}", [
                'is_active' => false,
            ])
            ->assertOk();

        $worker->refresh();
        $this->assertFalse((bool) $worker->is_active);
        $this->assertSame(0, $worker->tokens()->count());
    }

    public function test_sec04_trash_bin_force_delete_user_excludes_password_from_audit_log(): void
    {
        $superAdmin = User::create([
            'name' => 'Super Admin SEC04',
            'email' => 'super-sec04@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $superAdmin->roles()->attach(Role::where('name', 'super_admin')->first()->id);

        $deletedUser = User::create([
            'name' => 'Trash User SEC04',
            'email' => 'trash-sec04@example.test',
            'password' => Hash::make('VerySecret123!'),
            'is_active' => false,
        ]);
        $deletedUser->delete();

        $this->actingAs($superAdmin);

        Livewire::test(TrashBin::class)
            ->call('forceDeleteRecord', User::class, $deletedUser->id)
            ->assertNotified('Data telah dihapus permanen');

        $auditLog = AuditLog::where('action', 'force_deleted')
            ->where('table_name', 'users')
            ->where('record_id', $deletedUser->id)
            ->first();

        $this->assertNotNull($auditLog);
        $this->assertArrayNotHasKey('password', $auditLog->old_values ?? []);
        $this->assertArrayNotHasKey('remember_token', $auditLog->old_values ?? []);
    }

    public function test_sec06_harvest_season_resource_scopes_query_by_accessible_gardens(): void
    {
        $village = Village::create(['name' => 'Desa Panen', 'district' => 'Kemranjen', 'regency' => 'Banyumas', 'province' => 'Jawa Tengah']);
        $block = Block::create(['village_id' => $village->id, 'name' => 'Blok Panen']);
        $gardenA = Garden::create(['block_id' => $block->id, 'name' => 'Kebun Panen A']);
        $gardenB = Garden::create(['block_id' => $block->id, 'name' => 'Kebun Panen B']);

        $seasonA = HarvestSeason::create([
            'garden_id' => $gardenA->id,
            'name' => 'Musim Panen A',
            'start_date' => '2026-10-01',
            'status' => 'active',
        ]);
        $seasonB = HarvestSeason::create([
            'garden_id' => $gardenB->id,
            'name' => 'Musim Panen B',
            'start_date' => '2026-10-01',
            'status' => 'active',
        ]);

        $petaniUser = User::create([
            'name' => 'Petani Panen A',
            'email' => 'petani-sec06@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $petaniUser->roles()->attach(Role::where('name', 'petani')->first()->id);

        $ownerA = Owner::create(['user_id' => $petaniUser->id, 'name' => 'Owner Panen A', 'owner_type' => 'individual']);
        GardenOwner::create(['garden_id' => $gardenA->id, 'owner_id' => $ownerA->id, 'ownership_percentage' => 100]);

        $superAdmin = User::create([
            'name' => 'Super Admin Panen',
            'email' => 'super-sec06@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $superAdmin->roles()->attach(Role::where('name', 'super_admin')->first()->id);

        // Restricted user sees only seasons in accessible gardens
        $this->actingAs($petaniUser);
        $petaniSeasonIds = HarvestSeasonResource::getEloquentQuery()->pluck('id')->all();
        $this->assertContains($seasonA->id, $petaniSeasonIds);
        $this->assertNotContains($seasonB->id, $petaniSeasonIds);

        // Super admin sees all seasons across gardens
        $this->actingAs($superAdmin);
        $superSeasonIds = HarvestSeasonResource::getEloquentQuery()->pluck('id')->all();
        $this->assertContains($seasonA->id, $superSeasonIds);
        $this->assertContains($seasonB->id, $superSeasonIds);
    }

    public function test_sec08_trash_bin_masks_raw_exception_and_logs_server_side(): void
    {
        $superAdmin = User::create([
            'name' => 'Super Admin SEC08',
            'email' => 'super-sec08@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $superAdmin->roles()->attach(Role::where('name', 'super_admin')->first()->id);

        $village = Village::create([
            'name' => 'Desa Error Test',
            'district' => 'Kemranjen',
            'regency' => 'Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        Block::withTrashed()->where('village_id', $village->id)->forceDelete();
        $village->delete();

        $internalMarker = 'SIMULATED_INTERNAL_DB_FAILURE_MARKER';
        Village::forceDeleting(function (Village $model) use ($village, $internalMarker): void {
            if ($model->id === $village->id) {
                throw new RuntimeException($internalMarker);
            }
        });

        Log::spy();

        $this->actingAs($superAdmin);

        Livewire::test(TrashBin::class)
            ->call('forceDeleteRecord', Village::class, $village->id)
            ->assertNotified(
                Notification::make()
                    ->title('Gagal Hapus Permanen')
                    ->body('Terjadi kesalahan sistem saat menghapus data permanen. Silakan periksa log server.')
                    ->danger()
            );

        // Verify exception details were logged server-side
        Log::shouldHaveReceived('error')
            ->once()
            ->withArgs(function (string $message, array $context) use ($village, $internalMarker): bool {
                return $message === 'TrashBin forceDeleteRecord failed'
                    && ($context['model'] ?? null) === Village::class
                    && ($context['record_id'] ?? null) === $village->id
                    && ($context['error'] ?? null) === $internalMarker;
            });
    }

    public function test_sec03_model_deactivation_and_soft_delete_automatically_revoke_tokens(): void
    {
        $userA = User::create([
            'name' => 'Filament Deactivated User',
            'email' => 'filament-deactivate@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $userA->roles()->attach(Role::where('name', 'petani')->first()->id);
        $userA->createToken('mobile-a');
        $this->assertSame(1, $userA->tokens()->count());

        // Simulates deactivation via Filament UserResource or non-API service
        $userA->update(['is_active' => false]);
        $this->assertSame(0, $userA->tokens()->count());

        $userB = User::create([
            'name' => 'Soft Deleted User',
            'email' => 'soft-delete-token@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $userB->roles()->attach(Role::where('name', 'tenaga_kerja')->first()->id);
        $userB->createToken('mobile-b');
        $this->assertSame(1, $userB->tokens()->count());

        $userB->delete();
        $this->assertSame(0, $userB->tokens()->count());
    }

    public function test_sec01_filament_owner_resource_scopes_all_non_admin_roles(): void
    {
        $village = Village::create([
            'name' => 'Desa Owner Scope',
            'district' => 'Kemranjen',
            'regency' => 'Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $block = Block::create(['village_id' => $village->id, 'name' => 'Blok Owner Scope']);
        $gardenA = Garden::create(['block_id' => $block->id, 'name' => 'Kebun Owner A']);
        $gardenB = Garden::create(['block_id' => $block->id, 'name' => 'Kebun Owner B']);

        $legacyOwnerUser = User::create([
            'name' => 'Legacy Owner Role User',
            'email' => 'legacy-owner-scope@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $legacyOwnerUser->roles()->attach(Role::where('name', 'petani')->first()->id);

        $ownerA = Owner::create(['user_id' => $legacyOwnerUser->id, 'name' => 'Owner Scoped A', 'owner_type' => 'individual']);
        $ownerB = Owner::create(['name' => 'Owner Unrelated B', 'phone' => '081299998888', 'owner_type' => 'individual']);

        GardenOwner::create(['garden_id' => $gardenA->id, 'owner_id' => $ownerA->id, 'ownership_percentage' => 100]);
        GardenOwner::create(['garden_id' => $gardenB->id, 'owner_id' => $ownerB->id, 'ownership_percentage' => 100]);

        $superAdmin = User::create([
            'name' => 'Super Admin Owner Scope',
            'email' => 'super-owner-scope@example.test',
            'password' => Hash::make('Password123!'),
            'is_active' => true,
        ]);
        $superAdmin->roles()->attach(Role::where('name', 'super_admin')->first()->id);

        // Legacy 'owner' role must be territorially scoped and cannot see unrelated owners
        $this->actingAs($legacyOwnerUser);
        $scopedOwnerIds = FilamentOwnerResource::getEloquentQuery()->pluck('id')->all();
        $this->assertContains($ownerA->id, $scopedOwnerIds);
        $this->assertNotContains($ownerB->id, $scopedOwnerIds);

        // Super admin sees all owners
        $this->actingAs($superAdmin);
        $adminOwnerIds = FilamentOwnerResource::getEloquentQuery()->pluck('id')->all();
        $this->assertContains($ownerA->id, $adminOwnerIds);
        $this->assertContains($ownerB->id, $adminOwnerIds);
    }
}
