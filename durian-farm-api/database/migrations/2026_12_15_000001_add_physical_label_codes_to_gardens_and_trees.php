<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('gardens') && ! Schema::hasColumn('gardens', 'label_code')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->string('label_code', 16)->nullable()->unique('uq_gardens_label_code')->after('village_garden_number');
            });
        }

        if (Schema::hasTable('trees') && ! Schema::hasColumn('trees', 'garden_tree_sequence')) {
            Schema::table('trees', function (Blueprint $table) {
                $table->unsignedInteger('garden_tree_sequence')->nullable()->after('tree_number');
                $table->unique(['garden_id', 'garden_tree_sequence'], 'uq_trees_garden_tree_sequence');
            });
        }

        $now = now();

        // Backfill gardens.label_code deterministically (A, B, ..., Z, AA, ...) including soft-deleted gardens
        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'label_code')) {
            $usedCodes = DB::table('gardens')
                ->whereNotNull('label_code')
                ->pluck('label_code')
                ->map(fn ($code) => strtoupper(trim((string) $code)))
                ->flip()
                ->all();

            $counter = (int) (DB::table('code_sequences')
                ->where('scope_key', 'garden_label_code')
                ->value('last_number') ?? 0);

            $gardens = DB::table('gardens')
                ->whereNull('label_code')
                ->orderBy('created_at')
                ->orderBy('id')
                ->select('id')
                ->get();

            foreach ($gardens as $garden) {
                do {
                    $counter++;
                    $candidate = $this->encodeAlphabetCode($counter);
                } while (isset($usedCodes[$candidate]));

                $usedCodes[$candidate] = true;
                DB::table('gardens')->where('id', $garden->id)->update(['label_code' => $candidate]);
            }

            if ($counter > 0) {
                DB::table('code_sequences')->updateOrInsert(
                    ['scope_key' => 'garden_label_code'],
                    ['last_number' => $counter, 'updated_at' => $now]
                );
            }
        }

        // Backfill trees.garden_tree_sequence per garden (1, 2, 3, ...) including soft-deleted trees
        if (Schema::hasTable('trees') && Schema::hasColumn('trees', 'garden_tree_sequence')) {
            $trees = DB::table('trees')
                ->whereNull('garden_tree_sequence')
                ->whereNotNull('garden_id')
                ->orderBy('garden_id')
                ->orderBy('created_at')
                ->orderBy('id')
                ->select('id', 'garden_id')
                ->get();

            $gardenCounters = [];
            foreach ($trees as $tree) {
                $gardenId = (string) $tree->garden_id;
                if (! isset($gardenCounters[$gardenId])) {
                    $existingMax = (int) DB::table('trees')
                        ->where('garden_id', $gardenId)
                        ->max('garden_tree_sequence');
                    $seqMax = (int) (DB::table('code_sequences')
                        ->where('scope_key', 'tree_in_garden:'.$gardenId)
                        ->value('last_number') ?? 0);
                    $gardenCounters[$gardenId] = max($existingMax, $seqMax);
                }

                $gardenCounters[$gardenId]++;
                DB::table('trees')
                    ->where('id', $tree->id)
                    ->update(['garden_tree_sequence' => $gardenCounters[$gardenId]]);
            }

            foreach ($gardenCounters as $gardenId => $maxNum) {
                DB::table('code_sequences')->updateOrInsert(
                    ['scope_key' => 'tree_in_garden:'.$gardenId],
                    ['last_number' => $maxNum, 'updated_at' => $now]
                );
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('trees') && Schema::hasColumn('trees', 'garden_tree_sequence')) {
            Schema::table('trees', function (Blueprint $table) {
                $table->dropUnique('uq_trees_garden_tree_sequence');
                $table->dropColumn('garden_tree_sequence');
            });
        }

        if (Schema::hasTable('gardens') && Schema::hasColumn('gardens', 'label_code')) {
            Schema::table('gardens', function (Blueprint $table) {
                $table->dropUnique('uq_gardens_label_code');
                $table->dropColumn('label_code');
            });
        }
    }

    private function encodeAlphabetCode(int $number): string
    {
        $code = '';
        $n = max(1, $number);
        while ($n > 0) {
            $rem = ($n - 1) % 26;
            $code = chr(65 + $rem).$code;
            $n = intdiv($n - 1, 26);
        }

        return $code;
    }
};
