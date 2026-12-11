<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('territory_references')) {
            Schema::create('territory_references', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('level', 20)->index(); // province | regency | district | village
                $table->string('code', 30);
                $table->string('parent_code', 30)->nullable()->index();
                $table->string('name', 150)->index();
                $table->string('source', 150)->nullable();
                $table->string('version', 80)->nullable();
                $table->date('effective_date')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();

                $table->unique(['level', 'code'], 'uq_territory_ref_level_code');
                $table->index(['level', 'parent_code', 'name'], 'idx_territory_ref_hierarchy');
            });
        }

        if (Schema::hasTable('villages') && ! Schema::hasColumn('villages', 'reference_code')) {
            Schema::table('villages', function (Blueprint $table) {
                $table->string('reference_code', 30)->nullable()->index()->after('village_code');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('villages') && Schema::hasColumn('villages', 'reference_code')) {
            Schema::table('villages', function (Blueprint $table) {
                $table->dropColumn('reference_code');
            });
        }

        Schema::dropIfExists('territory_references');
    }
};
