<?php

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Grant sync.access permission to the petani role (strictly scoped to own gardens/account by TerritoryScopeService).
     */
    public function up(): void
    {
        $petaniRole = Role::query()->where('name', 'petani')->first();
        if (! $petaniRole) {
            return;
        }

        $syncPerm = Permission::firstOrCreate(
            ['name' => 'sync.access'],
            ['description' => 'Mengakses API sinkronisasi data dalam cakupan akun']
        );

        $petaniRole->permissions()->syncWithoutDetaching([$syncPerm->id]);
    }

    /**
     * Safe no-op down to avoid revoking active sync permissions unexpectedly.
     */
    public function down(): void
    {
        // Intentionally left non-destructive.
    }
};
