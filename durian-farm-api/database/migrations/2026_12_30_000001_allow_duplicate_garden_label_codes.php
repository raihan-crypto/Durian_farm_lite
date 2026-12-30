<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'label_code')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->dropUnique('uq_gardens_label_code');
                $table->index('label_code', 'idx_gardens_label_code');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'label_code')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->dropIndex('idx_gardens_label_code');
            });
        }
    }
};
