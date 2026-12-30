<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Public Tree Information (QR Code)
    |--------------------------------------------------------------------------
    |
    | Fields that may be exposed on the public tree page reached by scanning
    | a tree QR Code (SRS 10.2 & 10.3). Personal data of owners, farmers,
    | phone numbers, accounts and exact coordinates are never exposed.
    |
    */

    'public_tree' => [
        'available_fields' => [
            'tree_code',
            'tree_name',
            'variety',
            'garden',
            'general_location',
            'planted_at',
            'age',
            'status',
            'photos',
            'latest_measurement',
        ],

        'default_fields' => [
            'tree_code',
            'tree_name',
            'variety',
            'garden',
            'general_location',
            'photos',
        ],

        'path_prefix' => 't',

        'rate_limit_per_minute' => (int) env('PUBLIC_TREE_RATE_LIMIT', 30),

        'max_public_photos' => 6,
    ],

    'qr_label' => [
        // Official authorized Telkom University logo asset path (PNG/SVG) placed inside QR center
        'logo_path' => env('DURIAN_QR_LABEL_LOGO_PATH', resource_path('assets/telkom-university-logo.png')),
    ],

    /*
    |--------------------------------------------------------------------------
    | Photo Uploads
    |--------------------------------------------------------------------------
    */

    'uploads' => [
        'disk' => env('DURIAN_UPLOAD_DISK', 'public'),
        'max_kilobytes' => (int) env('DURIAN_UPLOAD_MAX_KB', 5120),
        'mimes' => ['jpeg', 'jpg', 'png', 'webp'],
    ],

    /*
    |--------------------------------------------------------------------------
    | Plantation Activity Reference Options (SRS Bab 5)
    |--------------------------------------------------------------------------
    */

    'activities' => [
        'fertilization_methods' => [
            'tabur' => 'Tabur',
            'kocor' => 'Kocor',
            'semprot_daun' => 'Semprot Daun',
            'lainnya' => 'Lainnya',
        ],

        'flowering_statuses' => [
            'mulai' => 'Mulai Berbunga',
            'berbunga' => 'Berbunga Penuh',
            'selesai' => 'Selesai Berbunga',
        ],

        'fruit_development_stages' => [
            'pentil' => 'Pembentukan Bakal Buah / Pentil',
            'pembesaran' => 'Pembesaran Buah',
            'pematangan' => 'Pematangan',
            'siap_panen' => 'Siap Panen',
            'lainnya' => 'Lainnya',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Weather API Integration — Data Prakiraan Cuaca Terbuka BMKG
    |--------------------------------------------------------------------------
    |
    | Official BMKG Open Data endpoint (`https://www.bmkg.go.id/publik/cuaca/{adm4}`):
    | - 3-day village-level forecast (adm4 / Kemendagri Level-IV code)
    | - Updated twice daily by BMKG; rate limit 60 req/min/IP
    | - Attribution required: "Sumber: BMKG"
    |
    */

    'weather' => [
        'provider' => env('WEATHER_PROVIDER', 'bmkg'),
        'bmkg' => [
            'base_url' => env('BMKG_WEATHER_API_BASE_URL', 'https://www.bmkg.go.id/publik/cuaca'),
            'rate_limit_per_minute' => min(max((int) env('BMKG_WEATHER_RATE_LIMIT_PER_MINUTE', 45), 1), 55),
        ],
        'cache_ttl_minutes' => min(max((int) env('WEATHER_CACHE_TTL_MINUTES', 360), 30), 720),
        'timeout_seconds' => max((int) env('WEATHER_TIMEOUT_SECONDS', 10), 1),
        'retry_times' => min(max((int) env('WEATHER_RETRY_TIMES', 2), 0), 2),
        'retry_backoff_ms' => max((int) env('WEATHER_RETRY_BACKOFF_MS', 300), 100),
        'default_forecast_days' => min(max((int) env('WEATHER_DEFAULT_FORECAST_DAYS', 3), 1), 3),
        'proactive_sync_enabled' => filter_var(env('WEATHER_PROACTIVE_SYNC_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
        'attribution' => 'Sumber: BMKG',
    ],

    /*
    |--------------------------------------------------------------------------
    | IoT Telemetry Preparation (SRS Bab 14)
    |--------------------------------------------------------------------------
    */

    'iot' => [
        'ingest_key' => env('IOT_INGEST_KEY'),
        'ingest_rate_limit_per_minute' => (int) env('IOT_INGEST_RATE_LIMIT', 120),
        'ingest_ip_rate_limit_per_minute' => (int) env('IOT_INGEST_IP_RATE_LIMIT', 300),
        'auth_failure_limit_per_minute' => (int) env('IOT_AUTH_FAILURE_LIMIT', 10),
    ],

    /*
    |--------------------------------------------------------------------------
    | Web Daily Login Session (WEB_LOGIN_SESSION_SPEC)
    |--------------------------------------------------------------------------
    |
    | Enforces a 15-minute sliding idle timeout for active web sessions and a
    | hard daily authentication boundary at 23:59:59 Asia/Jakarta on the initial
    | login date. Does not affect mobile / non-web Sanctum tokens.
    |
    */

    'web_session' => [
        'timezone' => env('WEB_SESSION_TIMEZONE', 'Asia/Jakarta'),
        'idle_timeout_minutes' => (int) env('WEB_SESSION_IDLE_MINUTES', 15),
        'cookie_name' => env('WEB_SESSION_DAILY_COOKIE', 'durian_web_daily_auth'),
        'cookie_path' => env('WEB_SESSION_COOKIE_PATH', '/api/v1/auth'),
        'cookie_domain' => env('WEB_SESSION_COOKIE_DOMAIN'),
        'cookie_secure' => env('WEB_SESSION_COOKIE_SECURE'),
        'cookie_same_site' => env('WEB_SESSION_COOKIE_SAMESITE'),
        'web_device_names' => ['durian-farm-web'],
    ],

];
