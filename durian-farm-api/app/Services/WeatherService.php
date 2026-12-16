<?php

namespace App\Services;

use App\Exceptions\WeatherProviderException;
use App\Models\Garden;
use App\Models\MonitoringArea;
use App\Models\Village;
use App\Models\WeatherRecord;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class WeatherService
{
    public const MIN_CACHE_MINUTES = 30;

    public const MAX_CACHE_MINUTES = 720;

    public const LEGACY_GOOGLE_SOURCE = 'google_weather';

    public const VILLAGE_LOCATION_LABEL = 'Prakiraan BMKG tingkat Desa';

    public function __construct(protected BmkgWeatherProvider $bmkgProvider) {}

    /**
     * Strictly resolve the BMKG Level-IV village code (adm4) via Garden -> Block -> Village.
     * Uses verified `villages.reference_code` (Kepmendagri format XX.XX.XX.XXXX).
     * Never falls back to coordinates, device GPS, village names, guessed codes, or another village.
     *
     * @return array{village: Village, adm4: string}|null
     */
    public function resolveBmkgLocationForGarden(Garden $garden): ?array
    {
        $garden->loadMissing(['block.village']);
        $village = $garden->block?->village;

        if (! $village) {
            return null;
        }

        $code = trim((string) ($village->reference_code ?? ''));
        if (! BmkgWeatherProvider::isValidAdm4Code($code)) {
            return null;
        }

        return [
            'village' => $village,
            'adm4' => $code,
        ];
    }

    /**
     * Retrieve nearest BMKG forecast slot for a garden using its Village's verified adm4 code
     * (shared village-level cache, lock-deduplicated). Clearly marked `is_realtime = false`
     * because BMKG Open Data provides 3-day forecasts updated twice daily.
     *
     * @return array<string, mixed>
     */
    public function getCurrentConditionsForGarden(
        Garden $garden,
        ?MonitoringArea $area = null,
        bool $forceRefresh = false,
    ): array {
        $this->ensureBmkgProviderConfigured();
        $this->pruneExpiredWeatherRecords();

        $resolved = $this->resolveBmkgLocationForGarden($garden);
        if ($resolved === null) {
            throw new WeatherProviderException(
                'weather_bmkg_code_missing',
                'Kode wilayah BMKG belum tersedia untuk Desa kebun ini.',
                422,
            );
        }

        $village = $resolved['village'];
        $adm4 = $resolved['adm4'];

        ['bundle' => $bundle, 'cached' => $cached] = $this->getVillageForecastBundle(
            $village,
            $adm4,
            $garden->id,
            $forceRefresh,
        );

        $nearest = $bundle['nearest_slot'];
        $fetchedAt = Carbon::parse($bundle['fetched_at'])->utc();
        $record = $this->ensureEphemeralRecordForGarden($garden, $nearest, $fetchedAt, ! $cached);

        return [
            'id' => $record->id,
            'garden_id' => $garden->id,
            'monitoring_area_id' => null,
            'garden' => ['id' => $garden->id, 'name' => $garden->name],
            'village' => [
                'id' => $village->id,
                'name' => $village->name,
                'reference_code' => $adm4,
            ],
            'monitoring_area' => null,
            'location_source' => 'village_bmkg',
            'location_label' => self::VILLAGE_LOCATION_LABEL,
            'is_realtime' => false,
            'recorded_at' => $nearest['datetime'] ?? null,
            'local_datetime' => $nearest['local_datetime'] ?? null,
            'analysis_date' => $bundle['analysis_date'] ?? null,
            'fetched_at' => $bundle['fetched_at'],
            'expires_at' => $bundle['expires_at'],
            'cached' => $cached,
            'temperature_c' => $nearest['temperature_c'] ?? null,
            'humidity_percent' => $nearest['humidity_percent'] ?? null,
            'rainfall_mm' => $nearest['rainfall_mm'] ?? null,
            'wind_speed' => $nearest['wind_speed'] ?? null,
            'wind_speed_unit' => $nearest['wind_speed_unit'] ?? null,
            'wind_direction' => $nearest['wind_direction'] ?? null,
            'cloud_cover_percent' => $nearest['cloud_cover_percent'] ?? null,
            'visibility_text' => $nearest['visibility_text'] ?? null,
            'weather_condition' => $nearest['weather_condition'] ?? null,
            'timezone' => $bundle['timezone'] ?? 'Asia/Jakarta',
            'source' => BmkgWeatherProvider::SOURCE_NAME,
            'attribution' => $bundle['attribution'],
            'created_at' => $record->created_at?->toISOString(),
        ];
    }

    /**
     * Force-refresh BMKG forecast for a garden and return its ephemeral normalized WeatherRecord.
     */
    public function fetchAndStoreForGarden(Garden $garden, ?MonitoringArea $area = null): WeatherRecord
    {
        $payload = $this->getCurrentConditionsForGarden($garden, $area, forceRefresh: true);

        return WeatherRecord::query()
            ->with(['garden.block.village', 'monitoringArea:id,name'])
            ->findOrFail($payload['id']);
    }

    /**
     * Retrieve cached 3-day BMKG weather forecast for a garden (shared village-level cache).
     * Horizon is capped at 3 days to match official BMKG Open Data coverage.
     *
     * @return array<string, mixed>
     */
    public function getForecastForGarden(
        Garden $garden,
        ?MonitoringArea $area = null,
        ?int $days = null,
        bool $forceRefresh = false,
    ): array {
        $this->ensureBmkgProviderConfigured();

        $resolved = $this->resolveBmkgLocationForGarden($garden);
        if ($resolved === null) {
            throw new WeatherProviderException(
                'weather_bmkg_code_missing',
                'Kode wilayah BMKG belum tersedia untuk Desa kebun ini.',
                422,
            );
        }

        $village = $resolved['village'];
        $adm4 = $resolved['adm4'];
        $daysCount = min(
            max((int) ($days ?? config('durian.weather.default_forecast_days', BmkgWeatherProvider::MAX_FORECAST_DAYS)), 1),
            BmkgWeatherProvider::MAX_FORECAST_DAYS,
        );

        ['bundle' => $bundle, 'cached' => $cached] = $this->getVillageForecastBundle(
            $village,
            $adm4,
            $garden->id,
            $forceRefresh,
        );

        return [
            'garden' => ['id' => $garden->id, 'name' => $garden->name],
            'village' => [
                'id' => $village->id,
                'name' => $village->name,
                'reference_code' => $adm4,
            ],
            'monitoring_area' => null,
            'location_source' => 'village_bmkg',
            'location_label' => self::VILLAGE_LOCATION_LABEL,
            'is_realtime' => false,
            'provider' => $bundle['provider'],
            'attribution' => $bundle['attribution'],
            'timezone' => $bundle['timezone'] ?? 'Asia/Jakarta',
            'analysis_date' => $bundle['analysis_date'] ?? null,
            'fetched_at' => $bundle['fetched_at'],
            'expires_at' => $bundle['expires_at'],
            'cached' => $cached,
            'days' => array_slice($bundle['days'], 0, $daysCount),
        ];
    }

    /**
     * Invalidate cached BMKG forecast entries and purge ephemeral provider rows for a Village
     * when its administrative `reference_code` changes.
     */
    public function invalidateVillageCache(string $villageId): void
    {
        Cache::forever($this->villageVersionKey($villageId), (string) Str::uuid());

        WeatherRecord::query()
            ->whereIn('source', [BmkgWeatherProvider::SOURCE_NAME, self::LEGACY_GOOGLE_SOURCE])
            ->whereHas('garden.block', fn ($q) => $q->where('village_id', $villageId))
            ->delete();
    }

    /**
     * Purge ephemeral provider weather rows for a garden when reassigned to another Block/Village.
     */
    public function invalidateGardenWeatherRecords(string $gardenId): void
    {
        WeatherRecord::query()
            ->whereIn('source', [BmkgWeatherProvider::SOURCE_NAME, self::LEGACY_GOOGLE_SOURCE])
            ->where('garden_id', $gardenId)
            ->delete();
    }

    /**
     * Purge legacy Google Weather cache rows immediately and remove expired BMKG cache rows
     * from `weather_records`. Never removes non-provider domain records.
     */
    public function pruneExpiredWeatherRecords(): int
    {
        $cutoff = Carbon::now()->subMinutes($this->cacheTtlMinutes());

        $legacyDeleted = WeatherRecord::query()
            ->where('source', self::LEGACY_GOOGLE_SOURCE)
            ->delete();

        $expiredBmkgDeleted = WeatherRecord::query()
            ->where('source', BmkgWeatherProvider::SOURCE_NAME)
            ->where(function ($q) use ($cutoff): void {
                $q->whereNull('created_at')
                    ->orWhere('created_at', '<=', $cutoff);
            })
            ->delete();

        return $legacyDeleted + $expiredBmkgDeleted;
    }

    public function cacheTtlMinutes(): int
    {
        return min(
            max((int) config('durian.weather.cache_ttl_minutes', 360), self::MIN_CACHE_MINUTES),
            self::MAX_CACHE_MINUTES,
        );
    }

    protected function villageVersionKey(string $villageId): string
    {
        return "weather:bmkg:village_version:{$villageId}";
    }

    protected function villageVersion(string $villageId): string
    {
        $version = Cache::get($this->villageVersionKey($villageId));

        return is_string($version) && $version !== '' ? $version : 'v1';
    }

    public function villageForecastCacheKey(string $villageId, string $adm4): string
    {
        $ver = $this->villageVersion($villageId);

        return "weather:bmkg:village:{$villageId}:{$ver}:adm4:{$adm4}";
    }

    /**
     * Retrieve or fetch the unified BMKG 3-day forecast bundle for a Village adm4 code,
     * shared across both `/latest` and `/forecast` and across all gardens in the same Village.
     *
     * @return array{bundle: array<string, mixed>, cached: bool}
     */
    protected function getVillageForecastBundle(
        Village $village,
        string $adm4,
        string $gardenId,
        bool $forceRefresh,
    ): array {
        $cacheKey = $this->villageForecastCacheKey($village->id, $adm4);
        $ttlMinutes = $this->cacheTtlMinutes();

        if (! $forceRefresh) {
            $cached = Cache::get($cacheKey);
            if (is_array($cached) && ! $this->isCachePayloadExpired($cached)) {
                Log::info('BMKG Weather cache hit', [
                    'provider' => BmkgWeatherProvider::SOURCE_NAME,
                    'cache_status' => 'hit',
                    'garden_id' => $gardenId,
                    'village_id' => $village->id,
                    'adm4' => $adm4,
                    'analysis_date' => $cached['analysis_date'] ?? null,
                ]);

                return ['bundle' => $cached, 'cached' => true];
            }
        }

        $lock = Cache::lock("weather:lock:bmkg:{$village->id}:{$adm4}", 15);

        return $lock->block(10, function () use ($village, $adm4, $gardenId, $cacheKey, $ttlMinutes, $forceRefresh): array {
            if (! $forceRefresh) {
                $cachedAfterWait = Cache::get($cacheKey);
                if (is_array($cachedAfterWait) && ! $this->isCachePayloadExpired($cachedAfterWait)) {
                    return ['bundle' => $cachedAfterWait, 'cached' => true];
                }
            }

            Log::info('BMKG Weather cache miss', [
                'provider' => BmkgWeatherProvider::SOURCE_NAME,
                'cache_status' => 'miss',
                'garden_id' => $gardenId,
                'village_id' => $village->id,
                'adm4' => $adm4,
            ]);

            $mapped = $this->bmkgProvider->fetchForecastByAdm4($adm4);

            $fetchedAt = Carbon::now()->utc();
            $expiresAt = $fetchedAt->copy()->addMinutes($ttlMinutes);

            $bundle = [
                'provider' => $mapped['provider'],
                'attribution' => $mapped['attribution'],
                'adm4' => $mapped['adm4'],
                'timezone' => $mapped['timezone'],
                'analysis_date' => $mapped['analysis_date'],
                'location' => $mapped['location'],
                'nearest_slot' => $mapped['nearest_slot'],
                'days' => $mapped['days'],
                'fetched_at' => $fetchedAt->toISOString(),
                'expires_at' => $expiresAt->toISOString(),
            ];

            Cache::put($cacheKey, $bundle, $expiresAt);

            return ['bundle' => $bundle, 'cached' => false];
        });
    }

    /**
     * Store or reuse an ephemeral normalized BMKG WeatherRecord row for the garden
     * without storing raw BMKG payload JSON.
     *
     * @param  array<string, mixed>  $nearestSlot
     */
    protected function ensureEphemeralRecordForGarden(
        Garden $garden,
        array $nearestSlot,
        Carbon $fetchedAt,
        bool $replaceExisting,
    ): WeatherRecord {
        if (! $replaceExisting) {
            $existing = WeatherRecord::query()
                ->where('garden_id', $garden->id)
                ->where('source', BmkgWeatherProvider::SOURCE_NAME)
                ->orderByDesc('created_at')
                ->first();

            if ($existing !== null) {
                return $existing;
            }
        }

        WeatherRecord::query()
            ->where('garden_id', $garden->id)
            ->whereIn('source', [BmkgWeatherProvider::SOURCE_NAME, self::LEGACY_GOOGLE_SOURCE])
            ->delete();

        $record = new WeatherRecord([
            'monitoring_area_id' => null,
            'garden_id' => $garden->id,
            'recorded_at' => ! empty($nearestSlot['datetime'])
                ? Carbon::parse($nearestSlot['datetime'])
                : $fetchedAt,
            'temperature_c' => $nearestSlot['temperature_c'] ?? null,
            'humidity_percent' => $nearestSlot['humidity_percent'] ?? null,
            'rainfall_mm' => $nearestSlot['rainfall_mm'] ?? null,
            'wind_speed' => $nearestSlot['wind_speed'] ?? null,
            'weather_condition' => $nearestSlot['weather_condition'] ?? null,
            'source' => BmkgWeatherProvider::SOURCE_NAME,
            'raw_data' => null,
        ]);
        $record->created_at = $fetchedAt;
        $record->save();

        return $record;
    }

    /**
     * Format an ephemeral WeatherRecord row cleanly without exposing precision coordinates.
     *
     * @return array<string, mixed>
     */
    public function formatRecordPayload(
        WeatherRecord $record,
        bool $cached = true,
    ): array {
        $isBmkg = $record->source === BmkgWeatherProvider::SOURCE_NAME;
        $fetchedAt = $record->created_at ? Carbon::parse($record->created_at)->utc() : Carbon::now()->utc();
        $expiresAt = $isBmkg ? $fetchedAt->copy()->addMinutes($this->cacheTtlMinutes()) : null;
        $village = $record->relationLoaded('garden') && $record->garden?->relationLoaded('block')
            ? $record->garden->block?->village
            : null;

        return [
            'id' => $record->id,
            'garden_id' => $record->garden_id,
            'monitoring_area_id' => $record->monitoring_area_id,
            'garden' => $record->relationLoaded('garden') && $record->garden ? [
                'id' => $record->garden->id,
                'name' => $record->garden->name,
            ] : null,
            'village' => $village ? [
                'id' => $village->id,
                'name' => $village->name,
                'reference_code' => $village->reference_code,
            ] : null,
            'monitoring_area' => $record->relationLoaded('monitoringArea') && $record->monitoringArea ? [
                'id' => $record->monitoringArea->id,
                'name' => $record->monitoringArea->name,
            ] : null,
            'location_source' => $isBmkg ? 'village_bmkg' : ($record->monitoring_area_id ? 'monitoring_area' : 'garden'),
            'location_label' => $isBmkg ? self::VILLAGE_LOCATION_LABEL : null,
            'is_realtime' => false,
            'recorded_at' => $record->recorded_at?->toISOString(),
            'fetched_at' => $fetchedAt->toISOString(),
            'expires_at' => $expiresAt?->toISOString(),
            'cached' => $cached,
            'temperature_c' => $record->temperature_c !== null ? (float) $record->temperature_c : null,
            'humidity_percent' => $record->humidity_percent !== null ? (float) $record->humidity_percent : null,
            'rainfall_mm' => $record->rainfall_mm !== null ? (float) $record->rainfall_mm : null,
            'wind_speed' => $record->wind_speed !== null ? (float) $record->wind_speed : null,
            'wind_speed_unit' => $record->wind_speed !== null ? 'km/jam' : null,
            'weather_condition' => $record->weather_condition,
            'source' => $record->source,
            'attribution' => $isBmkg ? $this->bmkgProvider->attribution() : null,
            'created_at' => $record->created_at?->toISOString(),
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    protected function isCachePayloadExpired(array $payload): bool
    {
        if (empty($payload['expires_at']) || ! is_string($payload['expires_at'])) {
            return true;
        }

        try {
            return Carbon::parse($payload['expires_at'])->isPast();
        } catch (\Throwable) {
            return true;
        }
    }

    protected function ensureBmkgProviderConfigured(): void
    {
        $provider = strtolower(trim((string) config('durian.weather.provider', 'bmkg')));
        if ($provider !== 'bmkg') {
            throw new WeatherProviderException(
                'weather_provider_unsupported',
                'Provider cuaca yang dikonfigurasi tidak didukung. Gunakan Data Prakiraan Cuaca Terbuka BMKG.',
                503,
            );
        }
    }
}
