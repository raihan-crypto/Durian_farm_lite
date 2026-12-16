<?php

namespace App\Providers;

use App\Models\AgriculturalProduct;
use App\Models\Block;
use App\Models\DurianVariety;
use App\Models\FertilizationRecord;
use App\Models\FloweringRecord;
use App\Models\FruitDevelopmentRecord;
use App\Models\Garden;
use App\Models\HarvestRecord;
use App\Models\HarvestSale;
use App\Models\ProductCategory;
use App\Models\SprayingRecord;
use App\Models\Tree;
use App\Models\TreeMeasurement;
use App\Models\Village;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // 1. Rate limiter for public tree QR token access
        RateLimiter::for('public-tree', function (Request $request) {
            $perMinute = max((int) config('durian.public_tree.rate_limit_per_minute', 30), 1);

            return Limit::perMinute($perMinute)->by($request->ip());
        });

        // 2. Strict rate limiter for authentication login (prevent credential stuffing / brute force)
        RateLimiter::for('auth-login', function (Request $request) {
            $key = strtolower((string) $request->input('email')).'|'.$request->ip();

            return Limit::perMinute(10)->by($key);
        });

        // 2b. Rate limiter for public self-registration
        RateLimiter::for('auth-register', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });

        // 2c. Rate limiter for web daily session recovery & cookie logout
        RateLimiter::for('auth-web-session', function (Request $request) {
            return Limit::perMinute(120)->by($request->ip());
        });

        // 3. General API rate limiter for authenticated users / client IP
        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(120)->by($request->user()?->id ?: $request->ip());
        });

        // 4. Rate limiter for mobile sync batch push
        RateLimiter::for('sync-batch', function (Request $request) {
            return Limit::perMinute(60)->by($request->user()?->id ?: $request->ip());
        });

        // 5. Rate limiter for photo uploads
        RateLimiter::for('photo-upload', function (Request $request) {
            return Limit::perMinute(30)->by($request->user()?->id ?: $request->ip());
        });

        // 5a. Dedicated rate limiter for Google Weather endpoints to control upstream quota & cost
        RateLimiter::for('weather-api', function (Request $request) {
            return Limit::perMinute(30)->by($request->user()?->id ?: $request->ip());
        });

        // 5b. Layered rate limiter for IoT telemetry ingest (strict brute-force protection + per-device burst + IP ceiling)
        RateLimiter::for('iot-telemetry', function (Request $request) {
            $configuredKey = (string) config('durian.iot.ingest_key', '');
            $providedKey = (string) $request->header('X-IoT-Ingest-Key', '');
            $isAuthenticated = $configuredKey !== '' && hash_equals($configuredKey, $providedKey);

            $tooManyResponse = function (Request $request, array $headers) {
                return response()->json([
                    'success' => false,
                    'message' => 'Terlalu banyak permintaan telemetri IoT. Silakan coba lagi beberapa saat.',
                ], 429, $headers);
            };

            if (! $isAuthenticated) {
                $authLimit = max((int) config('durian.iot.auth_failure_limit_per_minute', 10), 1);

                return Limit::perMinute($authLimit)
                    ->by('iot-auth-fail:'.$request->ip())
                    ->response($tooManyResponse);
            }

            $deviceCode = strtolower(trim((string) $request->input('device_code', 'unknown')));
            $deviceLimit = max((int) config('durian.iot.ingest_rate_limit_per_minute', 120), 1);
            $ipLimit = max((int) config('durian.iot.ingest_ip_rate_limit_per_minute', 300), 1);

            return [
                Limit::perMinute($deviceLimit)
                    ->by('iot-device:'.$deviceCode)
                    ->response($tooManyResponse),
                Limit::perMinute($ipLimit)
                    ->by('iot-ip:'.$request->ip())
                    ->response($tooManyResponse),
            ];
        });

        // 6. Master data cache invalidation listeners
        DurianVariety::saved(fn () => Cache::forget('durian:master:varieties:active'));
        DurianVariety::deleted(fn () => Cache::forget('durian:master:varieties:active'));

        ProductCategory::saved(fn () => Cache::forget('durian:master:categories:active'));
        ProductCategory::deleted(fn () => Cache::forget('durian:master:categories:active'));

        AgriculturalProduct::saved(fn () => Cache::forget('durian:master:products:active'));
        AgriculturalProduct::deleted(fn () => Cache::forget('durian:master:products:active'));

        // 7. Plantation mutation invalidation for dashboard caches
        $invalidateDashboard = function ($model) {
            $user = auth()->user();
            $orgId = $user?->organization_id ?? 'global';
            $nowMs = (int) round(microtime(true) * 1000);
            $orgKey = "org:{$orgId}:last_mutation_time";
            $globalKey = 'org:global:last_mutation_time';
            Cache::put($orgKey, max($nowMs, (int) Cache::get($orgKey, 0) + 1), 86400);
            Cache::put($globalKey, max($nowMs, (int) Cache::get($globalKey, 0) + 1), 86400);
        };

        Village::saved($invalidateDashboard);
        Village::deleted($invalidateDashboard);
        Block::saved($invalidateDashboard);
        Block::deleted($invalidateDashboard);
        Garden::saved($invalidateDashboard);
        Garden::deleted($invalidateDashboard);
        Tree::saved($invalidateDashboard);
        Tree::deleted($invalidateDashboard);
        HarvestRecord::saved($invalidateDashboard);
        HarvestRecord::deleted($invalidateDashboard);
        HarvestSale::saved($invalidateDashboard);
        HarvestSale::deleted($invalidateDashboard);
        HarvestSale::restored($invalidateDashboard);
        FertilizationRecord::saved($invalidateDashboard);
        SprayingRecord::saved($invalidateDashboard);
        FloweringRecord::saved($invalidateDashboard);
        FruitDevelopmentRecord::saved($invalidateDashboard);
        TreeMeasurement::saved($invalidateDashboard);
    }
}
