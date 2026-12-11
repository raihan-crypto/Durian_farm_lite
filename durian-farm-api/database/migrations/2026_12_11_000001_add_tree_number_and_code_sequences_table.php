<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('code_sequences')) {
            Schema::create('code_sequences', function (Blueprint $table) {
                $table->string('scope_key', 120)->primary();
                $table->unsignedBigInteger('last_number')->default(0);
                $table->timestamp('updated_at')->nullable();
            });
        }

        if (Schema::hasTable('gardens') && ! Schema::hasColumn('gardens', 'village_garden_number')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->unsignedInteger('village_garden_number')->nullable()->index()->after('garden_code');
            });
        }

        if (Schema::hasTable('trees')) {
            Schema::table('trees', function (Blueprint $table) {
                if (! Schema::hasColumn('trees', 'tree_number')) {
                    $table->unsignedBigInteger('tree_number')->nullable()->unique('uq_trees_tree_number')->after('tree_identity_number');
                }
                $table->string('tree_code', 100)->nullable()->change();
            });
        }

        $now = now();

        // Backfill village_garden_number for existing gardens with a block/village
        $gardens = DB::table('gardens')
            ->join('blocks', 'gardens.block_id', '=', 'blocks.id')
            ->whereNull('gardens.village_garden_number')
            ->orderBy('gardens.created_at')
            ->orderBy('gardens.id')
            ->select('gardens.id', 'blocks.village_id')
            ->get();

        $villageCounters = [];
        foreach ($gardens as $garden) {
            $villageId = (string) $garden->village_id;
            $next = ($villageCounters[$villageId] ?? (int) DB::table('gardens')
                ->join('blocks', 'gardens.block_id', '=', 'blocks.id')
                ->where('blocks.village_id', $villageId)
                ->max('gardens.village_garden_number')) + 1;
            $villageCounters[$villageId] = $next;

            DB::table('gardens')->where('id', $garden->id)->update(['village_garden_number' => $next]);
        }

        foreach ($villageCounters as $villageId => $maxNum) {
            DB::table('code_sequences')->updateOrInsert(
                ['scope_key' => 'garden_in_village:'.$villageId],
                ['last_number' => $maxNum, 'updated_at' => $now]
            );
        }

        // Backfill tree_number for existing trees sequentially (including soft-deleted)
        $maxTreeNumber = (int) DB::table('trees')->max('tree_number');
        $trees = DB::table('trees')
            ->whereNull('tree_number')
            ->orderBy('created_at')
            ->orderBy('id')
            ->select('id')
            ->get();

        foreach ($trees as $tree) {
            $maxTreeNumber++;
            DB::table('trees')->where('id', $tree->id)->update(['tree_number' => $maxTreeNumber]);
        }

        if ($maxTreeNumber > 0) {
            DB::table('code_sequences')->updateOrInsert(
                ['scope_key' => 'tree_number'],
                ['last_number' => $maxTreeNumber, 'updated_at' => $now]
            );
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('trees') && Schema::hasColumn('trees', 'tree_number')) {
            Schema::table('trees', function (Blueprint $table) {
                $table->dropUnique('uq_trees_tree_number');
                $table->dropColumn('tree_number');
            });
        }

        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'village_garden_number')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->dropColumn('village_garden_number');
            });
        }

        Schema::dropIfExists('code_sequences');
    }
};
