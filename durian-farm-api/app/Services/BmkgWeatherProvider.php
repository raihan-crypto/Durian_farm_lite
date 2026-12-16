<?php

namespace App\Services;

use App\Exceptions\WeatherProviderException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;

class BmkgWeatherProvider
{
    public const SOURCE_NAME = 'bmkg';

    public const ATTRIBUTION_TEXT = 'Sumber: BMKG';

    public const MAX_FORECAST_DAYS = 3;

    /**
     * Regex for official Kemendagri / BMKG Level-IV administrative village code (adm4), e.g. `31.71.03.1001`.
     */
    public const ADM4_REGEX = '/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/';

    public static function isValidAdm4Code(?string $code): bool
    {
        if ($code === null) {
            return false;
        }

        return (bool) preg_match(self::ADM4_REGEX, trim($code));
    }

    /**
     * Fetch 3-day open weather forecast JSON from BMKG Open Data endpoint
     * (`GET https://www.bmkg.go.id/publik/cuaca/{adm4}`) and normalize into
     * a stable internal Durian Farm forecast structure.
     *
     * Never scrapes HTML pages, never guesses village codes, and never falls back to other providers.
     *
     * @return array{
     *     provider: string,
     *     attribution: string,
     *     adm4: string,
     *     timezone: string|null,
     *     analysis_date: string|null,
     *     location: array{
     *         adm4: string|null,
     *         desa: string|null,
     *         kecamatan: string|null,
     *         kotkab: string|null,
     *         provinsi: string|null
     *     },
     *     nearest_slot: array<string, mixed>,
     *     days: array<int, array<string, mixed>>
     * }
     */
    public function fetchForecastByAdm4(string $adm4): array
    {
        $normalizedCode = trim($adm4);
        if (! self::isValidAdm4Code($normalizedCode)) {
            throw new WeatherProviderException(
                'weather_bmkg_code_missing',
                'Kode wilayah BMKG tingkat IV tidak valid atau belum tersedia untuk Desa ini.',
                422,
            );
        }

        $payload = $this->requestJson($normalizedCode);

        $lokasi = is_array($payload['lokasi'] ?? null) ? $payload['lokasi'] : [];
        $dataList = is_array($payload['data'] ?? null) ? $payload['data'] : [];
        $firstEntry = is_array($dataList[0] ?? null) ? $dataList[0] : [];

        if ($lokasi === [] && is_array($firstEntry['lokasi'] ?? null)) {
            $lokasi = $firstEntry['lokasi'];
        }

        $returnedAdm4 = $this->extractString($lokasi, 'adm4');
        if ($returnedAdm4 !== null && $returnedAdm4 !== $normalizedCode) {
            Log::warning('BMKG response adm4 mismatch', [
                'provider' => self::SOURCE_NAME,
                'requested_adm4' => $normalizedCode,
                'returned_adm4' => $returnedAdm4,
            ]);

            throw new WeatherProviderException(
                'weather_bmkg_code_mismatch',
                'Kode wilayah yang dikembalikan layanan BMKG tidak cocok dengan Desa kebun ini.',
                422,
            );
        }

        $rawCuaca = is_array($firstEntry['cuaca'] ?? null) ? $firstEntry['cuaca'] : [];
        if ($rawCuaca === []) {
            throw new WeatherProviderException(
                'weather_unavailable',
                'Data prakiraan cuaca BMKG belum tersedia untuk Desa ini.',
                404,
            );
        }

        $timezone = $this->extractString($lokasi, 'timezone') ?? 'Asia/Jakarta';
        $slots = $this->flattenAndNormalizeSlots($rawCuaca, $timezone);

        if ($slots === []) {
            throw new WeatherProviderException(
                'weather_unavailable',
                'Data prakiraan cuaca BMKG kosong untuk Desa ini.',
                404,
            );
        }

        $days = $this->groupSlotsIntoDays($slots);
        if ($days === []) {
            throw new WeatherProviderException(
                'weather_unavailable',
                'Prakiraan 3 hari BMKG belum tersedia untuk Desa ini.',
                404,
            );
        }

        $nearestSlot = $this->selectNearestSlot($slots);
        $analysisDate = $nearestSlot['analysis_date']
            ?? collect($slots)->pluck('analysis_date')->filter()->first();

        return [
            'provider' => self::SOURCE_NAME,
            'attribution' => $this->attribution(),
            'adm4' => $normalizedCode,
            'timezone' => $timezone,
            'analysis_date' => $analysisDate,
            'location' => [
                'adm4' => $returnedAdm4 ?? $normalizedCode,
                'desa' => $this->extractString($lokasi, 'desa'),
                'kecamatan' => $this->extractString($lokasi, 'kecamatan'),
                'kotkab' => $this->extractString($lokasi, 'kotkab'),
                'provinsi' => $this->extractString($lokasi, 'provinsi'),
            ],
            'nearest_slot' => $nearestSlot,
            'days' => array_slice($days, 0, self::MAX_FORECAST_DAYS),
        ];
    }

    public function attribution(): string
    {
        return (string) config('durian.weather.attribution', self::ATTRIBUTION_TEXT);
    }

    /**
     * Execute an HTTPS GET request to BMKG Open Data JSON endpoint with conservative rate limiting
     * below BMKG's 60 req/min/IP limit, strict timeout, and limited retry only for transient 5xx/network errors.
     *
     * @return array<string, mixed>
     */
    protected function requestJson(string $adm4): array
    {
        $baseUrl = rtrim((string) config('durian.weather.bmkg.base_url', 'https://www.bmkg.go.id/publik/cuaca'), '/');
        if (! str_starts_with(strtolower($baseUrl), 'https://')) {
            throw new WeatherProviderException(
                'weather_invalid_configuration',
                'Konfigurasi endpoint BMKG wajib menggunakan HTTPS.',
                500,
            );
        }

        $maxPerMinute = min(max((int) config('durian.weather.bmkg.rate_limit_per_minute', 45), 1), 55);
        $rateKey = 'weather:bmkg:upstream_rate_limit';
        if (RateLimiter::tooManyAttempts($rateKey, $maxPerMinute)) {
            Log::warning('BMKG upstream internal rate limit reached', [
                'provider' => self::SOURCE_NAME,
                'adm4' => $adm4,
                'limit_per_minute' => $maxPerMinute,
                'error_code' => 'weather_rate_limited',
            ]);

            throw new WeatherProviderException(
                'weather_rate_limited',
                'Batas permintaan ke layanan cuaca BMKG sementara tercapai. Silakan coba lagi beberapa saat.',
                429,
            );
        }
        RateLimiter::hit($rateKey, 60);

        $url = "{$baseUrl}/".rawurlencode($adm4);
        $timeout = max((int) config('durian.weather.timeout_seconds', 10), 1);
        $retryTimes = min(max((int) config('durian.weather.retry_times', 2), 0), 2);
        $retryBackoffMs = max((int) config('durian.weather.retry_backoff_ms', 300), 100);

        $startedAt = microtime(true);

        try {
            $request = Http::acceptJson()
                ->withHeaders([
                    'User-Agent' => 'DurianFarm/1.0 (+weather-forecast-bmkg)',
                ])
                ->timeout($timeout);

            if ($retryTimes > 0) {
                $request = $request->retry(
                    $retryTimes,
                    $retryBackoffMs,
                    function (\Exception $exception): bool {
                        if ($exception instanceof ConnectionException) {
                            return true;
                        }
                        if ($exception instanceof RequestException && $exception->response) {
                            return $exception->response->serverError();
                        }

                        return false;
                    },
                    throw: false,
                );
            }

            /** @var Response $response */
            $response = $request->get($url);
        } catch (ConnectionException) {
            $latencyMs = (int) round((microtime(true) - $startedAt) * 1000);
            Log::warning('BMKG Weather API timeout/connection error', [
                'provider' => self::SOURCE_NAME,
                'adm4' => $adm4,
                'latency_ms' => $latencyMs,
                'error_code' => 'weather_timeout',
            ]);

            throw new WeatherProviderException(
                'weather_timeout',
                'Layanan prakiraan cuaca BMKG tidak merespons tepat waktu. Silakan coba lagi nanti.',
                504,
            );
        }

        $latencyMs = (int) round((microtime(true) - $startedAt) * 1000);
        $status = $response->status();

        if (! $response->successful()) {
            $errorClass = $this->classifyHttpFailure($status);
            Log::warning('BMKG Weather API upstream error', [
                'provider' => self::SOURCE_NAME,
                'adm4' => $adm4,
                'http_status' => $status,
                'latency_ms' => $latencyMs,
                'error_code' => $errorClass['error_code'],
            ]);

            throw new WeatherProviderException(
                $errorClass['error_code'],
                $errorClass['message'],
                $errorClass['http_status'],
            );
        }

        $json = $response->json();
        if (! is_array($json) || $json === []) {
            Log::warning('BMKG Weather API returned empty/non-JSON body', [
                'provider' => self::SOURCE_NAME,
                'adm4' => $adm4,
                'http_status' => $status,
                'latency_ms' => $latencyMs,
                'error_code' => 'weather_unavailable',
            ]);

            throw new WeatherProviderException(
                'weather_unavailable',
                'Data prakiraan cuaca BMKG belum tersedia atau tidak terbaca untuk Desa ini.',
                404,
            );
        }

        Log::info('BMKG Weather API request succeeded', [
            'provider' => self::SOURCE_NAME,
            'adm4' => $adm4,
            'http_status' => $status,
            'latency_ms' => $latencyMs,
        ]);

        return $json;
    }

    /**
     * @param  array<int, mixed>  $rawCuaca
     * @return array<int, array<string, mixed>>
     */
    protected function flattenAndNormalizeSlots(array $rawCuaca, string $timezone): array
    {
        $flat = [];
        foreach ($rawCuaca as $group) {
            if (! is_array($group)) {
                continue;
            }
            // BMKG returns nested arrays per day (`cuaca[dayIdx][slotIdx]`), or flat slot arrays in some fixtures.
            if (array_key_exists('datetime', $group) || array_key_exists('local_datetime', $group)) {
                $flat[] = $group;
            } else {
                foreach ($group as $slot) {
                    if (is_array($slot)) {
                        $flat[] = $slot;
                    }
                }
            }
        }

        $normalized = [];
        foreach ($flat as $slot) {
            $localDatetime = $this->extractString($slot, 'local_datetime');
            $utcDatetime = $this->extractString($slot, 'datetime')
                ?? $this->extractString($slot, 'utc_datetime');

            $parsedUtc = $this->parseTimestamp($utcDatetime);
            $parsedLocal = $localDatetime ? $this->parseLocalTimestamp($localDatetime, $timezone) : null;

            if ($parsedUtc === null && $parsedLocal !== null) {
                $parsedUtc = $parsedLocal->copy()->utc();
            }
            if ($parsedLocal === null && $parsedUtc !== null) {
                $parsedLocal = $parsedUtc->copy()->setTimezone($timezone);
            }

            if ($parsedUtc === null || $parsedLocal === null) {
                continue;
            }

            $temp = $this->extractNumeric($slot, 't');
            $humidity = $this->extractNumeric($slot, 'hu');
            $precipMm = $this->extractNumeric($slot, 'tp');
            $windSpeed = $this->extractNumeric($slot, 'ws');
            $windDir = $this->extractString($slot, 'wd');
            $cloudCover = $this->extractNumeric($slot, 'tcc');
            $visibilityText = $this->extractString($slot, 'vs_text');
            $weatherDesc = $this->extractString($slot, 'weather_desc');
            $weatherCode = isset($slot['weather']) && is_numeric($slot['weather']) ? (int) $slot['weather'] : null;
            $analysisRaw = $this->extractString($slot, 'analysis_date');
            $analysisIso = $analysisRaw ? ($this->parseTimestamp($analysisRaw)?->toISOString() ?? $analysisRaw) : null;

            if (
                $temp === null &&
                $humidity === null &&
                $windSpeed === null &&
                $weatherDesc === null
            ) {
                continue;
            }

            $normalized[] = [
                'datetime' => $parsedUtc->toISOString(),
                'local_datetime' => $parsedLocal->format('Y-m-d H:i:s'),
                'local_date' => $parsedLocal->format('Y-m-d'),
                'local_time' => $parsedLocal->format('H:i'),
                'timestamp_unix' => $parsedUtc->getTimestamp(),
                'analysis_date' => $analysisIso,
                'temperature_c' => $temp,
                'humidity_percent' => $humidity,
                'rainfall_mm' => $precipMm,
                'wind_speed' => $windSpeed,
                'wind_speed_unit' => $windSpeed !== null ? 'km/jam' : null,
                'wind_direction' => $windDir,
                'cloud_cover_percent' => $cloudCover,
                'visibility_text' => $visibilityText,
                'weather_code' => $weatherCode,
                'weather_condition' => $weatherDesc,
            ];
        }

        usort($normalized, fn (array $a, array $b): int => $a['timestamp_unix'] <=> $b['timestamp_unix']);

        return $normalized;
    }

    /**
     * Group normalized 3-hourly BMKG slots by local date (max 3 days).
     *
     * @param  array<int, array<string, mixed>>  $slots
     * @return array<int, array<string, mixed>>
     */
    protected function groupSlotsIntoDays(array $slots): array
    {
        $byDate = [];
        foreach ($slots as $slot) {
            $byDate[$slot['local_date']][] = $slot;
        }

        ksort($byDate);

        $days = [];
        foreach (array_slice($byDate, 0, self::MAX_FORECAST_DAYS, true) as $date => $daySlots) {
            $temps = array_values(array_filter(array_column($daySlots, 'temperature_c'), fn ($v) => $v !== null));
            $hums = array_values(array_filter(array_column($daySlots, 'humidity_percent'), fn ($v) => $v !== null));
            $rains = array_values(array_filter(array_column($daySlots, 'rainfall_mm'), fn ($v) => $v !== null));
            $winds = array_values(array_filter(array_column($daySlots, 'wind_speed'), fn ($v) => $v !== null));

            // Representative daytime condition: prefer slot closest to 12:00 local time, fallback to first non-null
            $repCondition = null;
            $bestDiff = PHP_INT_MAX;
            foreach ($daySlots as $s) {
                if ($s['weather_condition'] === null) {
                    continue;
                }
                $hour = (int) substr((string) $s['local_time'], 0, 2);
                $diff = abs($hour - 12);
                if ($diff < $bestDiff) {
                    $bestDiff = $diff;
                    $repCondition = $s['weather_condition'];
                }
            }

            $periods = array_map(fn (array $s): array => [
                'datetime' => $s['datetime'],
                'local_datetime' => $s['local_datetime'],
                'local_time' => $s['local_time'],
                'weather_condition' => $s['weather_condition'],
                'temperature_c' => $s['temperature_c'],
                'humidity_percent' => $s['humidity_percent'],
                'rainfall_mm' => $s['rainfall_mm'],
                'wind_speed' => $s['wind_speed'],
                'wind_speed_unit' => $s['wind_speed_unit'],
                'wind_direction' => $s['wind_direction'],
                'cloud_cover_percent' => $s['cloud_cover_percent'],
                'visibility_text' => $s['visibility_text'],
            ], $daySlots);

            $days[] = [
                'date' => $date,
                'weather_condition' => $repCondition,
                'temperature_min_c' => $temps !== [] ? round((float) min($temps), 1) : null,
                'temperature_max_c' => $temps !== [] ? round((float) max($temps), 1) : null,
                'humidity_min_percent' => $hums !== [] ? round((float) min($hums), 1) : null,
                'humidity_max_percent' => $hums !== [] ? round((float) max($hums), 1) : null,
                'precipitation_sum_mm' => $rains !== [] ? round((float) array_sum($rains), 1) : null,
                'wind_speed_max' => $winds !== [] ? round((float) max($winds), 1) : null,
                'periods' => $periods,
            ];
        }

        return $days;
    }

    /**
     * Select the forecast slot closest to current time (preferring current/upcoming slot).
     * Always labeled as a BMKG forecast period (never real-time observation).
     *
     * @param  array<int, array<string, mixed>>  $slots
     * @return array<string, mixed>
     */
    protected function selectNearestSlot(array $slots): array
    {
        $nowTs = Carbon::now()->utc()->getTimestamp();
        $best = $slots[0];
        $bestDiff = abs($best['timestamp_unix'] - $nowTs);

        foreach ($slots as $slot) {
            $diff = abs($slot['timestamp_unix'] - $nowTs);
            if ($diff < $bestDiff) {
                $best = $slot;
                $bestDiff = $diff;
            }
        }

        unset($best['timestamp_unix'], $best['local_date'], $best['local_time']);

        return $best;
    }

    /**
     * @return array{error_code: string, message: string, http_status: int}
     */
    protected function classifyHttpFailure(int $status): array
    {
        if ($status === 429) {
            return [
                'error_code' => 'weather_rate_limited',
                'message' => 'Batas permintaan layanan cuaca BMKG sementara tercapai (60 req/menit). Silakan coba lagi beberapa saat.',
                'http_status' => 429,
            ];
        }

        if ($status === 404) {
            return [
                'error_code' => 'weather_bmkg_code_not_found',
                'message' => 'Kode wilayah BMKG untuk Desa ini tidak ditemukan pada layanan BMKG.',
                'http_status' => 422,
            ];
        }

        if ($status >= 500) {
            return [
                'error_code' => 'weather_provider_unavailable',
                'message' => 'Layanan prakiraan cuaca BMKG sedang mengalami gangguan sementara. Silakan coba lagi nanti.',
                'http_status' => 503,
            ];
        }

        return [
            'error_code' => 'weather_provider_error',
            'message' => 'Data prakiraan cuaca BMKG gagal dimuat. Fitur kebun lainnya tetap dapat digunakan.',
            'http_status' => 502,
        ];
    }

    protected function extractNumeric(array $data, string $key): ?float
    {
        if (! array_key_exists($key, $data)) {
            return null;
        }
        $value = $data[$key];
        if (! is_numeric($value)) {
            return null;
        }

        return round((float) $value, 2);
    }

    protected function extractString(array $data, string $key): ?string
    {
        if (! array_key_exists($key, $data)) {
            return null;
        }
        $value = $data[$key];
        if (! is_string($value)) {
            return null;
        }
        $trimmed = trim($value);

        return $trimmed !== '' ? $trimmed : null;
    }

    protected function parseTimestamp(?string $value): ?Carbon
    {
        if ($value === null || trim($value) === '') {
            return null;
        }

        try {
            return Carbon::parse($value, 'UTC')->utc();
        } catch (\Throwable) {
            return null;
        }
    }

    protected function parseLocalTimestamp(string $value, string $timezone): ?Carbon
    {
        try {
            return Carbon::parse($value, $timezone);
        } catch (\Throwable) {
            try {
                return Carbon::parse($value, 'Asia/Jakarta');
            } catch (\Throwable) {
                return null;
            }
        }
    }
}
