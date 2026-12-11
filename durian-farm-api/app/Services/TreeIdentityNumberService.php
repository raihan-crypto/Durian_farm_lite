<?php

namespace App\Services;

use App\Models\DurianVariety;
use App\Models\Garden;
use App\Models\Tree;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TreeIdentityNumberService
{
    /**
     * Atomically allocate the next monotonic integer in a sequence scope.
     * Numbers are never reused even after soft-delete or hard-delete.
     */
    public function nextSequence(string $scopeKey, int $minFloor = 0): int
    {
        return DB::transaction(function () use ($scopeKey, $minFloor): int {
            $row = DB::table('code_sequences')
                ->where('scope_key', $scopeKey)
                ->lockForUpdate()
                ->first();

            if (! $row) {
                DB::table('code_sequences')->insertOrIgnore([
                    'scope_key' => $scopeKey,
                    'last_number' => max(0, $minFloor),
                    'updated_at' => now(),
                ]);

                $row = DB::table('code_sequences')
                    ->where('scope_key', $scopeKey)
                    ->lockForUpdate()
                    ->first();
            }

            $next = max((int) ($row?->last_number ?? 0), $minFloor) + 1;

            DB::table('code_sequences')
                ->where('scope_key', $scopeKey)
                ->update([
                    'last_number' => $next,
                    'updated_at' => now(),
                ]);

            return $next;
        });
    }

    /**
     * Allocate the next permanent sequential number for a garden within a village.
     */
    public function nextGardenNumberInVillage(string $villageId): int
    {
        $currentMax = (int) DB::table('gardens')
            ->join('blocks', 'gardens.block_id', '=', 'blocks.id')
            ->where('blocks.village_id', $villageId)
            ->max('gardens.village_garden_number');

        return $this->nextSequence('garden_in_village:'.$villageId, $currentMax);
    }

    /**
     * Allocate the next permanent monotonic tree number (NO_POHON).
     */
    public function nextTreeNumber(): int
    {
        $currentMax = (int) DB::table('trees')->max('tree_number');

        return $this->nextSequence('tree_number', $currentMax);
    }

    /**
     * Generate or recalculate the tree identification code:
     * [KODE_DESA]-[NO_KEBUN_DI_DESA]-[NO_POHON]-[KODE_VARIETAS]
     * e.g. D02-07-012-BW
     *
     * Returns null when village code, garden sequence, or variety is incomplete
     * (never fabricates temporary placeholder codes).
     */
    public function generateForTree(Tree $tree): ?string
    {
        if (empty($tree->tree_number)) {
            $tree->tree_number = $this->nextTreeNumber();
        }

        $garden = ($tree->isDirty('garden_id') || ! $tree->relationLoaded('garden'))
            ? Garden::withTrashed()->with(['block.village'])->find($tree->garden_id)
            : ($tree->garden ?? Garden::withTrashed()->with(['block.village'])->find($tree->garden_id));

        $variety = ($tree->isDirty('variety_id') || ! $tree->relationLoaded('variety'))
            ? DurianVariety::withTrashed()->find($tree->variety_id)
            : ($tree->variety ?? DurianVariety::withTrashed()->find($tree->variety_id));

        $block = $garden?->block;
        $village = $block?->village;

        // 1. KODE_DESA (verified village_code only; never fabricate)
        $villageCode = trim((string) ($village?->village_code ?? ''));
        if ($villageCode === '' || $garden === null || $village === null) {
            return null;
        }

        // 2. NO_KEBUN_DI_DESA (2+ digit zero-padded garden order in village)
        $gardenNumber = $garden->village_garden_number;
        if (empty($gardenNumber)) {
            $gardenNumber = $this->nextGardenNumberInVillage($village->id);
            $garden->forceFill(['village_garden_number' => $gardenNumber])->saveQuietly();
        }
        $gardenSegment = sprintf('%02d', (int) $gardenNumber);

        // 3. NO_POHON (3+ digit zero-padded permanent tree number)
        $treeNumberSegment = sprintf('%03d', (int) $tree->tree_number);

        // 4. KODE_VARIETAS
        if ($variety === null) {
            return null;
        }
        $codeCandidate = strtoupper(trim((string) ($variety->code ?: $variety->name)));
        $varietyCode = substr((string) preg_replace('/[^A-Z0-9]/', '', $codeCandidate), 0, 4);
        if ($varietyCode === '') {
            return null;
        }

        $candidate = sprintf('%s-%s-%s-%s', $villageCode, $gardenSegment, $treeNumberSegment, $varietyCode);

        // Check for collision at destination garden or global NIK without changing trees.id
        $collision = Tree::withTrashed()
            ->where(function ($q) use ($candidate, $tree) {
                $q->where('tree_identity_number', $candidate)
                    ->orWhere(function ($sub) use ($candidate, $tree) {
                        $sub->where('garden_id', $tree->garden_id)
                            ->where('tree_code', $candidate);
                    });
            })
            ->when($tree->id, fn ($q) => $q->where('id', '!=', $tree->id))
            ->exists();

        if ($collision) {
            throw ValidationException::withMessages([
                'garden_id' => 'Terjadi benturan kode pohon di kebun tujuan. Periksa nomor pohon sebelum memindahkan.',
            ]);
        }

        return $candidate;
    }
}
