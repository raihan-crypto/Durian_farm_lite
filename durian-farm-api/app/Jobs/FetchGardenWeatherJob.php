<?php

namespace App\Jobs;

use App\Exceptions\WeatherProviderException;
use App\Models\Garden;
use App\Models\MonitoringArea;
use App\Services\WeatherService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

class FetchGardenWeatherJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $backoff = 30;

    public function __construct(
        public ?string $gardenId = null,
        public ?string $monitoringAreaId = null,
    ) {}

    /**
     * Refresh BMKG 3-day weather forecast strictly using each Village's verified adm4 code
     * (`Garden -> Block -> Village.reference_code`), deduplicating per Village so multiple gardens
     * in the same Village share a single BMKG upstream request, and purging expired/legacy rows.
     */
    public function handle(WeatherService $weatherService): void
    {
        $weatherService->pruneExpiredWeatherRecords();

        if ($this->monitoringAreaId !== null) {
            $area = MonitoringArea::query()->with('garden.block.village')->find($this->monitoringAreaId);
            if ($area && $area->garden) {
                $weatherService->getCurrentConditionsForGarden($area->garden, null, forceRefresh: true);
            }

            return;
        }

        $query = Garden::query()
            ->with('block.village')
            ->whereHas('block.village', function ($village): void {
                $village->whereNotNull('reference_code')->where('reference_code', '!=', '');
            });

        if ($this->gardenId !== null) {
            $query->where('id', $this->gardenId);
        }

        $refreshedVillageIds = [];

        foreach ($query->cursor() as $garden) {
            $villageId = $garden->block?->village_id;
            $forceRefresh = $villageId === null || ! isset($refreshedVillageIds[$villageId]);

            try {
                $weatherService->getCurrentConditionsForGarden($garden, null, forceRefresh: $forceRefresh);
                if ($villageId !== null) {
                    $refreshedVillageIds[$villageId] = true;
                }
            } catch (WeatherProviderException $e) {
                Log::warning('Sinkronisasi prakiraan BMKG dilewati/gagal', [
                    'garden_id' => $garden->id,
                    'village_id' => $villageId,
                    'error_code' => $e->errorCode,
                ]);
                if (in_array($e->errorCode, ['weather_rate_limited', 'weather_provider_unsupported'], true)) {
                    break;
                }
            } catch (Throwable) {
                Log::warning('Gagal mengambil prakiraan cuaca BMKG', [
                    'garden_id' => $garden->id,
                    'village_id' => $villageId,
                    'error_code' => 'weather_provider_error',
                ]);
            }
        }
    }
}
