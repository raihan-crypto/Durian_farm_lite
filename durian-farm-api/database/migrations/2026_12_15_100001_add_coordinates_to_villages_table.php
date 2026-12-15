<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add nullable representative coordinates for weather lookup to `villages`
     * per GOOGLE_WEATHER_API_SPEC §3 (additive, preserves all existing records).
     */
    public function up(): void
    {
        if (Schema::hasTable('villages')) {
            Schema::table('villages', function (Blueprint $table) {
                if (! Schema::hasColumn('villages', 'latitude')) {
                    $table->decimal('latitude', 10, 7)->nullable()->after('province');
                }
                if (! Schema::hasColumn('villages', 'longitude')) {
                    $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
                }
                if (! Schema::hasColumn('villages', 'coordinate_source')) {
                    $table->string('coordinate_source', 100)->nullable()->after('longitude');
                }
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('villages')) {
            Schema::table('villages', function (Blueprint $table) {
                $columns = [];
                foreach (['coordinate_source', 'longitude', 'latitude'] as $col) {
                    if (Schema::hasColumn('villages', $col)) {
                        $columns[] = $col;
                    }
                }
                if ($columns !== []) {
                    $table->dropColumn($columns);
                }
            });
        }
    }
};
