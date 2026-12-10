<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Allow gardens.block_id to be nullable when a garden is created with only its name
     * before location (Provinsi/Kabupaten/Kecamatan/Desa/Blok) is completed via "Lengkapi data".
     * Existing active gardens and historical data remain untouched.
     */
    public function up(): void
    {
        if (! Schema::hasTable('gardens')) {
            return;
        }

        $this->dropBlockIdForeignKeys();

        Schema::table('gardens', function (Blueprint $table) {
            $table->uuid('block_id')->nullable()->change();
            $table->foreign('block_id')->references('id')->on('blocks')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migration safely.
     */
    public function down(): void
    {
        if (! Schema::hasTable('gardens')) {
            return;
        }

        $this->dropBlockIdForeignKeys();

        Schema::table('gardens', function (Blueprint $table) {
            $table->uuid('block_id')->nullable(false)->change();
            $table->foreign('block_id')->references('id')->on('blocks')->onDelete('cascade');
        });
    }

    private function dropBlockIdForeignKeys(): void
    {
        foreach (Schema::getForeignKeys('gardens') as $fk) {
            if (in_array('block_id', $fk['columns'] ?? [], true) && ! empty($fk['name'])) {
                Schema::table('gardens', function (Blueprint $table) use ($fk) {
                    $table->dropForeign($fk['name']);
                });
            }
        }
    }
};
