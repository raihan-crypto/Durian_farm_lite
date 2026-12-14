<?php

$defaultOrigins = env('APP_ENV') === 'production'
    ? ''
    : 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174';

$rawOrigins = (string) env('CORS_ALLOWED_ORIGINS', $defaultOrigins);
$allowedOrigins = array_values(array_filter(array_map(
    static fn (string $origin): string => rtrim(trim($origin), '/'),
    explode(',', $rawOrigins),
)));

$rawPatterns = (string) env('CORS_ALLOWED_ORIGIN_PATTERNS', '');
$allowedOriginPatterns = array_values(array_filter(array_map(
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
    ],

    'exposed_headers' => [
        'Content-Disposition',
        'X-Idempotent-Replayed',
    ],

    'max_age' => (int) env('CORS_MAX_AGE', 600),

    'supports_credentials' => (bool) env('CORS_SUPPORTS_CREDENTIALS', false),

];
