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
    | Weather API Integration (SRS Bab 13)
    |--------------------------------------------------------------------------
    */

    'weather' => [
        'provider' => env('WEATHER_PROVIDER', 'open-meteo'),
        'base_url' => env('WEATHER_API_BASE_URL', 'https://api.open-meteo.com/v1/forecast'),
        'cache_ttl_minutes' => (int) env('WEATHER_CACHE_TTL_MINUTES', 30),
        'timeout_seconds' => (int) env('WEATHER_TIMEOUT_SECONDS', 10),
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
