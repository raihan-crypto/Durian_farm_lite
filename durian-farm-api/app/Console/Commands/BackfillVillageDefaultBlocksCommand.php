<?php

namespace App\Console\Commands;

use App\Models\Village;
use App\Services\TerritoryCodeService;
use Illuminate\Console\Command;

class BackfillVillageDefaultBlocksCommand extends Command
{
    protected $signature = 'durian:backfill-village-blocks {--all : Proses seluruh desa di tabel villages (tidak disarankan untuk katalog besar)}';

    protected $description = 'Backfill minimal 30 Blok awal (Blok 01-30) secara idempoten untuk Desa yang sudah digunakan oleh kebun';

    public function handle(TerritoryCodeService $territoryCodeService): int
    {
        $query = Village::query()->orderBy('name');
        if (! $this->option('all')) {
            $query->whereHas('gardens');
        }

        $villages = $query->get();
        $totalCreated = 0;

        foreach ($villages as $village) {
            $created = $territoryCodeService->ensureDefaultBlocksForVillage($village);
            $totalCreated += $created;
            $this->line(sprintf('Desa %s (%s): +%d blok awal', $village->name, $village->village_code ?? '-', $created));
        }

        $this->info(sprintf('Selesai: %d desa operasional diperiksa, %d blok baru ditambahkan.', $villages->count(), $totalCreated));

        return self::SUCCESS;
    }
}
