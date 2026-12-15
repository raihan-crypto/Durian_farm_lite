<?php

namespace App\Http\Middleware;

use App\Services\WebLoginSessionService;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnforceWebSessionPolicy
{
    public function __construct(protected WebLoginSessionService $webSessions) {}

    /**
     * Enforce server-side 15-minute idle timeout and 23:59:59 Asia/Jakarta daily boundary
     * strictly for web panel sessions while leaving mobile/non-web tokens untouched.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        if (! ($token instanceof PersonalAccessToken)) {
            return $next($request);
        }

        // Daily recovery tokens stored in HttpOnly cookies can never be used as API Bearer tokens.
        if ($this->webSessions->isWebDailyRecoveryToken($token)) {
            return response()->json([
                'success' => false,
                'error_code' => 'invalid_session_token',
                'message' => 'Token pemulihan tidak dapat digunakan secara langsung untuk akses API.',
            ], 401);
        }

        // Leave mobile and non-web API tokens completely untouched.
        if (! $this->webSessions->isWebActiveToken($token)) {
            return $next($request);
        }

        $dailyExpiresAt = $this->webSessions->extractDailyExpiresAt($token);
        if (! $dailyExpiresAt || $dailyExpiresAt->isPast()) {
            $familyId = $this->webSessions->extractFamilyId($token);
            $this->webSessions->revokeFamilyTokens($token->tokenable_type, $token->tokenable_id, $familyId);
            $token->delete();

            return response()->json([
                'success' => false,
                'error_code' => 'session_daily_expired',
                'message' => 'Batas sesi login harian (23.59 WIB) telah berakhir. Silakan masuk kembali dengan email dan kata sandi.',
            ], 401)->withCookie($this->webSessions->forgetDailyCookie($request));
        }

        if (! $token->expires_at || $token->expires_at->isPast()) {
            $token->delete();

            return response()->json([
                'success' => false,
                'error_code' => 'session_idle_expired',
                'message' => 'Sesi aktif Anda berakhir karena tidak ada aktivitas selama 15 menit.',
            ], 401);
        }

        // Automatic background requests, polling, heartbeat, or sync checks must NOT extend idle timeout.
        $isBackgroundRequest = $request->header('X-Background-Request') === '1'
            || $request->boolean('_background')
            || $request->is('api/v1/auth/logout')
            || $request->is('api/v1/auth/web-session/expire-active');

        $sessionMeta = $isBackgroundRequest
            ? $this->webSessions->sessionMetadataForToken($token)
            : $this->webSessions->slideIdleTimeout($token);

        $response = $next($request);

        if ($sessionMeta !== null) {
            $response->headers->set('X-Session-Idle-Expires-At', (string) $sessionMeta['idle_expires_at']);
            $response->headers->set('X-Session-Daily-Expires-At', (string) $sessionMeta['daily_expires_at']);
        }

        return $response;
    }
}
