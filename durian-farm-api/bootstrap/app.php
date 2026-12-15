<?php

use App\Http\Middleware\CheckPermission;
use App\Http\Middleware\CheckRole;
use App\Http\Middleware\EnforceWebSessionPolicy;
use App\Http\Middleware\EnsureUserIsActive;
use App\Http\Middleware\IdempotencyMiddleware;
use App\Services\WebLoginSessionService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: '*');

        $middleware->alias([
            'active' => EnsureUserIsActive::class,
            'web.session' => EnforceWebSessionPolicy::class,
            'role' => CheckRole::class,
            'permission' => CheckPermission::class,
            'idempotent' => IdempotencyMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (AuthenticationException $exception, Request $request) {
            if (! ($request->is('api/*') || $request->expectsJson())) {
                return null;
            }

            /** @var WebLoginSessionService $webSessions */
            $webSessions = app(WebLoginSessionService::class);
            $classified = $webSessions->classifyExpiredBearer($request->bearerToken());

            if ($classified !== null) {
                $response = response()->json([
                    'success' => false,
                    'error_code' => $classified['error_code'],
                    'message' => $classified['message'],
                ], 401);

                if ($classified['error_code'] === 'session_daily_expired') {
                    return $response->withCookie($webSessions->forgetDailyCookie($request));
                }

                return $response;
            }

            return response()->json([
                'success' => false,
                'message' => 'Unauthenticated.',
            ], 401);
        });
    })->create();
