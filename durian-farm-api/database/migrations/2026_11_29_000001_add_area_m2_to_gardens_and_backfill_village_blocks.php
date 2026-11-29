<?php

use App\Models\Village;
use App\Services\TerritoryCodeService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add canonical area_m2 to gardens (converting existing area_hectares * 10000)
     * and idempotently backfill 30 initial master blocks (01-30) for existing villages.
     */
    public function up(): void
    {
        if (Schema::hasTable('gardens') && ! Schema::hasColumn('gardens', 'area_m2')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->decimal('area_m2', 14, 2)->nullable()->after('area_hectares');
            });
        }

        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'area_m2') && Schema::hasColumn('gardens', 'area_hectares')) {
            DB::table('gardens')
                ->whereNull('area_m2')
                ->whereNotNull('area_hectares')
                ->update([
                    'area_m2' => DB::raw('ROUND(area_hectares * 10000, 2)'),
                ]);
        }

        if (Schema::hasTable('villages') && Schema::hasTable('blocks')) {
            $codeService = app(TerritoryCodeService::class);
            Village::query()->get()->each(function (Village $village) use ($codeService): void {
                $codeService->ensureDefaultBlocksForVillage($village);
            });
        }
    }

    /**
     * Reverse the schema addition safely without destroying existing hectares or block data.
     */
    public function down(): void
    {
        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'area_m2')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->dropColumn('area_m2');
            });
        }
    }
};
