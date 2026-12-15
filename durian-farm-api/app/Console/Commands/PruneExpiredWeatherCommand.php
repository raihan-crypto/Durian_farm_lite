<?php

namespace App\Console\Commands;

use App\Services\WeatherService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class PruneExpiredWeatherCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'durian:prune-weather';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Hapus cache prakiraan BMKG kedaluwarsa dan sisa record cuaca Google lama dari weather_records';

    /**
     * Execute the console command.
     */
    public function handle(WeatherService $weatherService): int
    {
        $deleted = $weatherService->pruneExpiredWeatherRecords();

        Log::info('Pruned expired/legacy weather cache records', [
            'deleted_count' => $deleted,
            'cache_ttl_minutes' => $weatherService->cacheTtlMinutes(),
        ]);

        $this->info("Berhasil menghapus {$deleted} baris cache cuaca kedaluwarsa/legacy.");

        return self::SUCCESS;
    }
}
