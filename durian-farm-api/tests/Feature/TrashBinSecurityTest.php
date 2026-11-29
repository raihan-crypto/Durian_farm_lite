<?php

namespace Tests\Feature;

use App\Filament\Pages\TrashBin;
use App\Models\AuditLog;
use App\Models\Block;
use App\Models\DurianVariety;
use App\Models\Garden;
use App\Models\Organization;
use App\Models\Role;
use App\Models\Tree;
use App\Models\TreeMeasurement;
use App\Models\User;
use App\Models\Village;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Livewire\Livewire;
use Tests\TestCase;

class TrashBinSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $regularAdmin;

    protected Organization $org;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);

        $this->org = Organization::create([
            'name' => 'TrashBin Test Org',
            'code' => 'TB-ORG',
            'status' => 'active',
        ]);

        $this->superAdmin = User::create([
            'name' => 'Super Admin',
            'email' => 'superadmin@durian.test',
            'password' => 'Password123!',
            'organization_id' => $this->org->id,
            'is_active' => true,
        ]);
        $this->superAdmin->roles()->attach(Role::where('name', 'super_admin')->firstOrFail());

        $this->regularAdmin = User::create([
            'name' => 'Regular Admin',
            'email' => 'admin@durian.test',
            'password' => 'Password123!',
            'organization_id' => $this->org->id,
            'is_active' => true,
        ]);
        $this->regularAdmin->roles()->attach(Role::where('name', 'admin')->firstOrFail());
    }

    public function test_non_super_admin_cannot_access_trash_bin(): void
    {
        $this->actingAs($this->regularAdmin);
        $this->assertFalse(TrashBin::canAccess());

        $village = Village::create([
            'name' => 'Desa Non Super',
            'district' => 'Kecamatan A',
            'regency' => 'Kabupaten B',
            'province' => 'Provinsi C',
        ]);
        $village->delete();

        $page = new TrashBin;
        $page->forceDeleteRecord(Village::class, $village->id);

        // Record must not be force-deleted
        $this->assertSoftDeleted('villages', ['id' => $village->id]);
    }

    public function test_class_outside_allowed_models_is_rejected(): void
    {
        $this->actingAs($this->superAdmin);

        Livewire::test(TrashBin::class)
            ->call('forceDeleteRecord', 'App\\Models\\NonExistentClass', 'some-id')
            ->assertNotified('Akses Ditolak');

        Livewire::test(TrashBin::class)
            ->call('restoreRecord', 'App\\Models\\NonExistentClass', 'some-id')
            ->assertNotified('Akses Ditolak');
    }

    public function test_force_delete_is_rejected_when_record_has_active_dependencies(): void
    {
        $this->actingAs($this->superAdmin);

        $village = Village::create([
            'name' => 'Desa Induk',
            'district' => 'Kecamatan D',
            'regency' => 'Kabupaten E',
            'province' => 'Provinsi F',
        ]);

        $block = Block::create([
            'village_id' => $village->id,
            'name' => 'Blok Dependen',
            'block_code' => 'BLK-DEP-01',
            'area_hectares' => 5.0,
        ]);

        $garden = Garden::create([
            'block_id' => $block->id,
            'name' => 'Kebun Dependen',
            'garden_code' => 'KBN-DEP-01',
            'area_hectares' => 2.0,
        ]);

        $variety = DurianVariety::create([
            'name' => 'Musang King Dep',
            'code' => 'MK-DEP',
        ]);

        $tree = Tree::create([
            'garden_id' => $garden->id,
            'variety_id' => $variety->id,
            'tree_code' => 'KBN-DEP-01-MK-001',
            'status' => 'active',
        ]);

        TreeMeasurement::create([
            'tree_id' => $tree->id,
            'measured_at' => now(),
            'height_meters' => 3.5,
            'trunk_diameter_cm' => 15.0,
        ]);

        // Soft delete tree and garden
        $tree->delete();
        $garden->delete();

        // 1. Try to force delete tree that still has tree_measurements
        Livewire::test(TrashBin::class)
            ->call('forceDeleteRecord', Tree::class, $tree->id)
            ->assertNotified('Gagal Hapus Permanen');

        $this->assertSoftDeleted('trees', ['id' => $tree->id]);

        // 2. Try to force delete garden that still has trees
        Livewire::test(TrashBin::class)
            ->call('forceDeleteRecord', Garden::class, $garden->id)
            ->assertNotified('Gagal Hapus Permanen');

        $this->assertSoftDeleted('gardens', ['id' => $garden->id]);
    }

    public function test_force_delete_succeeds_and_creates_audit_log_when_no_dependencies(): void
    {
        $this->actingAs($this->superAdmin);

        $village = Village::create([
            'name' => 'Desa Tanpa Blok',
            'district' => 'Kecamatan G',
            'regency' => 'Kabupaten H',
            'province' => 'Provinsi I',
        ]);
        Block::withTrashed()->where('village_id', $village->id)->forceDelete();
        $village->delete();

        $this->assertSoftDeleted('villages', ['id' => $village->id]);

        Livewire::test(TrashBin::class)
            ->call('forceDeleteRecord', Village::class, $village->id)
            ->assertNotified('Data telah dihapus permanen');

        $this->assertDatabaseMissing('villages', ['id' => $village->id]);

        $audit = AuditLog::where('table_name', 'villages')
            ->where('record_id', $village->id)
            ->where('action', 'force_deleted')
            ->first();

        $this->assertNotNull($audit);
        $this->assertSame($this->superAdmin->id, $audit->user_id);
        $this->assertSame('filament_trash_bin', $audit->new_values['source'] ?? null);
    }

    public function test_restore_record_succeeds_and_creates_audit_log(): void
    {
        $this->actingAs($this->superAdmin);

        $village = Village::create([
            'name' => 'Desa Akan Dipulihkan',
            'district' => 'Kecamatan J',
            'regency' => 'Kabupaten K',
            'province' => 'Provinsi L',
        ]);
        $village->delete();

        $this->assertSoftDeleted('villages', ['id' => $village->id]);

        Livewire::test(TrashBin::class)
            ->call('restoreRecord', Village::class, $village->id)
            ->assertNotified();

        $this->assertDatabaseHas('villages', [
            'id' => $village->id,
            'deleted_at' => null,
        ]);

        $audit = AuditLog::where('table_name', 'villages')
            ->where('record_id', $village->id)
            ->where('action', 'restored')
            ->first();

        $this->assertNotNull($audit);
        $this->assertSame($this->superAdmin->id, $audit->user_id);
    }

    public function test_api_reference_catalog_returns_hierarchical_banyumas_villages(): void
    {
        $response = $this->actingAs($this->superAdmin, 'sanctum')
            ->getJson('/api/v1/villages/reference-catalog');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.provinces.0.name', 'Jawa Tengah')
            ->assertJsonPath('data.provinces.0.regencies.0.name', 'Kabupaten Banyumas');

        $districts = $response->json('data.provinces.0.regencies.0.districts');
        $this->assertCount(27, $districts);
        $this->assertNotEmpty($districts[0]['villages'][0]['village_code'] ?? null);
    }

    public function test_api_trash_restore_rejects_trashed_parent_and_duplicate_conflict_with_422(): void
    {
        $village = Village::create([
            'name' => 'Alasmalang',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);

        $block = Block::create([
            'village_id' => $village->id,
            'name' => 'Blok Induk Terhapus',
            'block_code' => '11.01.01',
        ]);

        // Soft-delete child then parent
        $block->delete();
        $village->delete();

        // 1. Non-super_admin is forbidden from Trash Bin API
        $this->actingAs($this->regularAdmin, 'sanctum')
            ->getJson('/api/v1/trash-bin')
            ->assertStatus(403);

        // 2. Restoring block while parent village is still trashed returns 422
        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson("/api/v1/trash-bin/blocks/{$block->id}/restore")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSoftDeleted('blocks', ['id' => $block->id]);

        // 3. Simulate an existing active village with the same name & district -> restoring trashed village returns 422 duplicate conflict
        $conflictId = (string) Str::uuid();
        DB::table('villages')->insert([
            'id' => $conflictId,
            'name' => 'Alasmalang',
            'village_code' => '99.99',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
            'created_at' => now(),
            'updated_at' => now(),
            'deleted_at' => null,
        ]);

        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson("/api/v1/trash-bin/villages/{$village->id}/restore")
            ->assertStatus(422)
            ->assertJsonPath('success', false);

        $this->assertSoftDeleted('villages', ['id' => $village->id]);

        // 4. Remove duplicate active village -> restore parent village, then restore child block cleanly
        DB::table('villages')->where('id', $conflictId)->delete();

        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson("/api/v1/trash-bin/villages/{$village->id}/restore")
            ->assertOk()
            ->assertJsonPath('message', 'Data berhasil dipulihkan.');

        // Trash list exposes parent_label for the trashed block
        $trashRes = $this->actingAs($this->superAdmin, 'sanctum')
            ->getJson('/api/v1/trash-bin?entity=blocks')
            ->assertOk();
        $this->assertStringContainsString('Desa Alasmalang', (string) $trashRes->json('data.items.0.parent_label'));

        $this->actingAs($this->superAdmin, 'sanctum')
            ->postJson("/api/v1/trash-bin/blocks/{$block->id}/restore")
            ->assertOk()
            ->assertJsonPath('message', 'Data berhasil dipulihkan.');

        $this->assertDatabaseHas('blocks', [
            'id' => $block->id,
            'deleted_at' => null,
        ]);
    }
}
