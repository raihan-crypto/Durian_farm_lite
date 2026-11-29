<?php

namespace App\Console\Commands;

use App\Models\Village;
use App\Services\TerritoryCodeService;
use Illuminate\Console\Command;

class BackfillVillageDefaultBlocksCommand extends Command
{
    protected $signature = 'durian:backfill-village-blocks';

    protected $description = 'Backfill 30 master Blok awal (01-30) secara idempotent untuk seluruh Desa yang sudah ada';

    public function handle(TerritoryCodeService $territoryCodeService): int
    {
        $villages = Village::query()->orderBy('name')->get();
        $totalCreated = 0;

        foreach ($villages as $village) {
            $created = $territoryCodeService->ensureDefaultBlocksForVillage($village);
            $totalCreated += $created;
            $this->line(sprintf('Desa %s (%s): +%d blok awal', $village->name, $village->village_code ?? '-', $created));
        }

        $this->info(sprintf('Selesai: %d desa diperiksa, %d blok baru ditambahkan.', $villages->count(), $totalCreated));

        return self::SUCCESS;
    }
}
