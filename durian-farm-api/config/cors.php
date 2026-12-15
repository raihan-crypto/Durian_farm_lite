<?php

$defaultOrigins = env('APP_ENV') === 'production'
    ? ''
    : 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174';

$rawOrigins = (string) env('CORS_ALLOWED_ORIGINS', $defaultOrigins);
$allowedOrigins = array_values(array_filter(array_map(
    static fn (string $origin): string => rtrim(trim($origin), '/'),
    explode(',', $rawOrigins),
)));

$defaultOriginPatterns = env('APP_ENV') === 'production'
    ? []
    : [
        '#^https?://(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$#',
    ];

$rawPatterns = trim((string) env('CORS_ALLOWED_ORIGIN_PATTERNS', ''));
$allowedOriginPatterns = $rawPatterns === ''
    ? $defaultOriginPatterns
    : array_values(array_filter(array_map(
        static fn (string $pattern): string => trim($pattern),
        explode(',', $rawPatterns),
    )));

return [

    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Explicit allowlist for Durian Farm Web & Preview deployments.
    | Never configure '*' in production; supply exact frontend origins via
    | CORS_ALLOWED_ORIGINS (comma-separated, without trailing slash) and
    | optional strict regex patterns via CORS_ALLOWED_ORIGIN_PATTERNS.
    |
    */

    'paths' => ['api/*', 'sanctum/csrf-cookie', 'up'],

    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => $allowedOriginPatterns,

    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-Requested-With',
        'Idempotency-Key',
        'X-Idempotency-Key',
        'X-IoT-Key',
        'X-Background-Request',
    ],

    'exposed_headers' => [
        'Content-Disposition',
        'X-Idempotent-Replayed',
        'X-Session-Idle-Expires-At',
        'X-Session-Daily-Expires-At',
    ],

    'max_age' => (int) env('CORS_MAX_AGE', 600),

    'supports_credentials' => (bool) env('CORS_SUPPORTS_CREDENTIALS', true),

];
