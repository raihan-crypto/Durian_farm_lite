<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Cookie;

class WebLoginSessionService
{
    public const ACTIVE_SESSION_ABILITY = 'web:active-session';

    public const DAILY_RECOVERY_ABILITY = 'web:daily-recovery';

    public const DAILY_TOKEN_NAME = 'durian-farm-web:daily';

    private const FAMILY_PREFIX = 'family:';

    private const DAILY_EXP_PREFIX = 'daily_exp:';

    public function timezone(): string
    {
        return (string) config('durian.web_session.timezone', 'Asia/Jakarta');
    }

    public function idleTimeoutMinutes(): int
    {
        return max((int) config('durian.web_session.idle_timeout_minutes', 15), 1);
    }

    public function cookieName(): string
    {
        return (string) config('durian.web_session.cookie_name', 'durian_web_daily_auth');
    }

    /**
     * Determine whether a login or registration request originates from the web panel.
     */
    public function isWebClientRequest(Request $request, ?string $deviceName = null): bool
    {
        if (strtolower((string) $request->input('client_type', '')) === 'web') {
            return true;
        }

        $effectiveDevice = $deviceName ?? (string) $request->input('device_name', '');
        $webDeviceNames = (array) config('durian.web_session.web_device_names', ['durian-farm-web']);

        return in_array($effectiveDevice, $webDeviceNames, true);
    }

    /**
     * Calculate the hard daily authentication expiry: 23:59:59 Asia/Jakarta on the initial login date.
     */
    public function computeDailyExpiresAt(?Carbon $now = null): Carbon
    {
        $reference = ($now ?? Carbon::now())->copy()->timezone($this->timezone());

        return $reference->endOfDay()->setMicrosecond(0)->utc();
    }

    /**
     * Calculate the next sliding idle expiry, strictly clamped to the daily expiry boundary.
     */
    public function computeIdleExpiresAt(Carbon $dailyExpiresAt, ?Carbon $now = null): Carbon
    {
        $candidate = ($now ?? Carbon::now())->copy()->addMinutes($this->idleTimeoutMinutes())->setMicrosecond(0)->utc();
        $dailyUtc = $dailyExpiresAt->copy()->setMicrosecond(0)->utc();

        if ($candidate->greaterThan($dailyUtc)) {
            return $dailyUtc;
        }

        return $candidate;
    }

    public function isWebActiveToken(?PersonalAccessToken $token): bool
    {
        if (! $token) {
            return false;
        }

        return in_array(self::ACTIVE_SESSION_ABILITY, (array) $token->abilities, true);
    }

    public function isWebDailyRecoveryToken(?PersonalAccessToken $token): bool
    {
        if (! $token) {
            return false;
        }

        return in_array(self::DAILY_RECOVERY_ABILITY, (array) $token->abilities, true);
    }

    public function extractFamilyId(PersonalAccessToken $token): ?string
    {
        foreach ((array) $token->abilities as $ability) {
            if (is_string($ability) && str_starts_with($ability, self::FAMILY_PREFIX)) {
                $value = substr($ability, strlen(self::FAMILY_PREFIX));

                return $value !== '' ? $value : null;
            }
        }

        return null;
    }

    public function extractDailyExpiresAt(PersonalAccessToken $token): ?Carbon
    {
        foreach ((array) $token->abilities as $ability) {
            if (is_string($ability) && str_starts_with($ability, self::DAILY_EXP_PREFIX)) {
                $timestamp = substr($ability, strlen(self::DAILY_EXP_PREFIX));
                if (ctype_digit($timestamp)) {
                    return Carbon::createFromTimestampUTC((int) $timestamp);
                }
            }
        }

        return null;
    }

    /**
     * Issue a new web active session token (15-min sliding idle) paired with a server-verifiable
     * daily recovery token stored strictly in an HttpOnly cookie expiring at 23:59:59 Asia/Jakarta.
     *
     * @return array{
     *     token: string,
     *     expires_at: Carbon,
     *     daily_expires_at: Carbon,
     *     family_id: string,
     *     session: array<string, mixed>,
     *     cookie: Cookie
     * }
     */
    public function createWebSession(User $user, Request $request, string $deviceName = 'durian-farm-web'): array
    {
        $now = Carbon::now();
        $dailyExpiresAt = $this->computeDailyExpiresAt($now);
        $idleExpiresAt = $this->computeIdleExpiresAt($dailyExpiresAt, $now);
        $familyId = (string) Str::uuid();

        $dailyAbilities = [
            self::DAILY_RECOVERY_ABILITY,
            self::FAMILY_PREFIX.$familyId,
            self::DAILY_EXP_PREFIX.$dailyExpiresAt->getTimestamp(),
        ];
        $dailyToken = $user->createToken(self::DAILY_TOKEN_NAME, $dailyAbilities, $dailyExpiresAt)->plainTextToken;

        $activeAbilities = [
            '*',
            self::ACTIVE_SESSION_ABILITY,
            self::FAMILY_PREFIX.$familyId,
            self::DAILY_EXP_PREFIX.$dailyExpiresAt->getTimestamp(),
        ];
        $activeToken = $user->createToken($deviceName, $activeAbilities, $idleExpiresAt)->plainTextToken;

        return [
            'token' => $activeToken,
            'expires_at' => $idleExpiresAt,
            'daily_expires_at' => $dailyExpiresAt,
            'family_id' => $familyId,
            'session' => $this->formatSessionMetadata($idleExpiresAt, $dailyExpiresAt),
            'cookie' => $this->makeDailyCookie($dailyToken, $dailyExpiresAt, $request),
        ];
    }

    /**
     * Slide the active idle expiry forward on genuine user activity without ever extending
     * the hard daily authentication boundary. Keeps sibling active tabs in the same family aligned.
     *
     * @return array<string, mixed>|null
     */
    public function slideIdleTimeout(PersonalAccessToken $activeToken): ?array
    {
        if (! $this->isWebActiveToken($activeToken)) {
            return null;
        }

        $dailyExpiresAt = $this->extractDailyExpiresAt($activeToken);
        if (! $dailyExpiresAt || $dailyExpiresAt->isPast()) {
            return null;
        }

        $nextIdleExpiresAt = $this->computeIdleExpiresAt($dailyExpiresAt);
        $activeToken->forceFill(['expires_at' => $nextIdleExpiresAt])->save();

        $familyId = $this->extractFamilyId($activeToken);
        if ($familyId !== null) {
            PersonalAccessToken::query()
                ->where('tokenable_type', $activeToken->tokenable_type)
                ->where('tokenable_id', $activeToken->tokenable_id)
                ->where('id', '!=', $activeToken->id)
                ->get()
                ->each(function (PersonalAccessToken $sibling) use ($familyId, $nextIdleExpiresAt): void {
                    if ($this->isWebActiveToken($sibling) && $this->extractFamilyId($sibling) === $familyId) {
                        $sibling->forceFill(['expires_at' => $nextIdleExpiresAt])->save();
                    }
                });
        }

        return $this->formatSessionMetadata($nextIdleExpiresAt, $dailyExpiresAt);
    }

    /**
     * Build metadata payload for an existing active web session token.
     *
     * @return array<string, mixed>|null
     */
    public function sessionMetadataForToken(?PersonalAccessToken $token): ?array
    {
        if (! $this->isWebActiveToken($token)) {
            return null;
        }

        $dailyExpiresAt = $this->extractDailyExpiresAt($token);
        $idleExpiresAt = $token->expires_at ? Carbon::parse($token->expires_at)->utc() : null;

        if (! $dailyExpiresAt || ! $idleExpiresAt) {
            return null;
        }

        return $this->formatSessionMetadata($idleExpiresAt, $dailyExpiresAt);
    }

    /**
     * Attempt to recover an active web session strictly from the server-verified HttpOnly daily cookie.
     * Never extends the daily authentication expiry.
     *
     * @return array{
     *     ok: bool,
     *     status: int,
     *     error_code?: string,
     *     message: string,
     *     user?: User,
     *     token?: string,
     *     expires_at?: Carbon,
     *     session?: array<string, mixed>,
     *     cookie?: Cookie
     * }
     */
    public function recoverFromCookie(Request $request): array
    {
        $rawCookie = $request->cookie($this->cookieName());
        if (! is_string($rawCookie) || trim($rawCookie) === '') {
            return [
                'ok' => false,
                'status' => 401,
                'error_code' => 'daily_recovery_unavailable',
                'message' => 'Sesi login harian tidak tersedia. Silakan masuk dengan email dan kata sandi.',
            ];
        }

        $dailyToken = PersonalAccessToken::findToken($rawCookie);
        if (! $dailyToken || ! $this->isWebDailyRecoveryToken($dailyToken)) {
            return [
                'ok' => false,
                'status' => 401,
                'error_code' => 'daily_recovery_unavailable',
                'message' => 'Sesi login harian sudah tidak berlaku. Silakan masuk kembali dengan email dan kata sandi.',
                'cookie' => $this->forgetDailyCookie($request),
            ];
        }

        $familyId = $this->extractFamilyId($dailyToken);
        $dailyExpiresAt = $this->extractDailyExpiresAt($dailyToken)
            ?? ($dailyToken->expires_at ? Carbon::parse($dailyToken->expires_at)->utc() : null);

        if (! $dailyExpiresAt || $dailyExpiresAt->isPast() || ($dailyToken->expires_at && $dailyToken->expires_at->isPast())) {
            $this->revokeFamilyTokens($dailyToken->tokenable_type, $dailyToken->tokenable_id, $familyId);
            $dailyToken->delete();

            return [
                'ok' => false,
                'status' => 401,
                'error_code' => 'session_daily_expired',
                'message' => 'Batas sesi login harian (23.59 WIB) telah berakhir. Silakan masuk kembali dengan email dan kata sandi.',
                'cookie' => $this->forgetDailyCookie($request),
            ];
        }

        $user = $dailyToken->tokenable;
        if (! ($user instanceof User)) {
            $dailyToken->delete();

            return [
                'ok' => false,
                'status' => 401,
                'error_code' => 'daily_recovery_unavailable',
                'message' => 'Sesi login harian tidak valid. Silakan masuk kembali.',
                'cookie' => $this->forgetDailyCookie($request),
            ];
        }

        if (! $user->is_active) {
            $user->tokens()->delete();

            return [
                'ok' => false,
                'status' => 403,
                'error_code' => 'account_inactive',
                'message' => 'Akun Anda dinonaktifkan. Silakan hubungi administrator.',
                'cookie' => $this->forgetDailyCookie($request),
            ];
        }

        $now = Carbon::now();
        $idleExpiresAt = $this->computeIdleExpiresAt($dailyExpiresAt, $now);
        $effectiveFamilyId = $familyId ?? (string) Str::uuid();

        $activeAbilities = [
            '*',
            self::ACTIVE_SESSION_ABILITY,
            self::FAMILY_PREFIX.$effectiveFamilyId,
            self::DAILY_EXP_PREFIX.$dailyExpiresAt->getTimestamp(),
        ];

        $activeToken = $user->createToken('durian-farm-web', $activeAbilities, $idleExpiresAt)->plainTextToken;
        $dailyToken->forceFill(['last_used_at' => $now])->save();

        $user->load(['roles.permissions', 'organization', 'farmerProfile']);

        return [
            'ok' => true,
            'status' => 200,
            'message' => 'Sesi aktif berhasil dipulihkan dari status login harian.',
            'user' => $user,
            'token' => $activeToken,
            'expires_at' => $idleExpiresAt,
            'session' => $this->formatSessionMetadata($idleExpiresAt, $dailyExpiresAt),
        ];
    }

    /**
     * Revoke only the active session tokens of a family on idle expiry, preserving the daily cookie.
     */
    public function expireActiveSessionFamily(PersonalAccessToken $activeToken): void
    {
        $familyId = $this->extractFamilyId($activeToken);
        if ($familyId === null) {
            $activeToken->delete();

            return;
        }

        PersonalAccessToken::query()
            ->where('tokenable_type', $activeToken->tokenable_type)
            ->where('tokenable_id', $activeToken->tokenable_id)
            ->get()
            ->each(function (PersonalAccessToken $candidate) use ($familyId): void {
                if ($this->isWebActiveToken($candidate) && $this->extractFamilyId($candidate) === $familyId) {
                    $candidate->delete();
                }
            });
    }

    /**
     * Revoke both active session tokens and daily recovery tokens for a manual logout,
     * and return an expired cookie that removes the HttpOnly daily credential from the browser.
     */
    public function revokeManualLogout(Request $request, ?User $authenticatedUser = null): Cookie
    {
        $revokedFamilies = [];

        $currentToken = $authenticatedUser?->currentAccessToken();
        if ($currentToken instanceof PersonalAccessToken) {
            $familyId = $this->extractFamilyId($currentToken);
            if ($familyId !== null) {
                $this->revokeFamilyTokens($currentToken->tokenable_type, $currentToken->tokenable_id, $familyId);
                $revokedFamilies[$familyId] = true;
            }
            $currentToken->delete();
        } elseif ($rawBearer = $request->bearerToken()) {
            $bearerModel = PersonalAccessToken::findToken($rawBearer);
            if ($bearerModel) {
                $familyId = $this->extractFamilyId($bearerModel);
                if ($familyId !== null) {
                    $this->revokeFamilyTokens($bearerModel->tokenable_type, $bearerModel->tokenable_id, $familyId);
                    $revokedFamilies[$familyId] = true;
                }
                $bearerModel->delete();
            }
        }

        $rawCookie = $request->cookie($this->cookieName());
        if (is_string($rawCookie) && trim($rawCookie) !== '') {
            $dailyToken = PersonalAccessToken::findToken($rawCookie);
            if ($dailyToken) {
                $familyId = $this->extractFamilyId($dailyToken);
                if ($familyId !== null && ! isset($revokedFamilies[$familyId])) {
                    $this->revokeFamilyTokens($dailyToken->tokenable_type, $dailyToken->tokenable_id, $familyId);
                }
                $dailyToken->delete();
            }
        }

        return $this->forgetDailyCookie($request);
    }

    /**
     * Delete all tokens (both active and daily recovery) that belong to a session family.
     */
    public function revokeFamilyTokens(string $tokenableType, string|int $tokenableId, ?string $familyId): void
    {
        if ($familyId === null) {
            return;
        }

        PersonalAccessToken::query()
            ->where('tokenable_type', $tokenableType)
            ->where('tokenable_id', $tokenableId)
            ->get()
            ->each(function (PersonalAccessToken $candidate) use ($familyId): void {
                if ($this->extractFamilyId($candidate) === $familyId) {
                    $candidate->delete();
                }
            });
    }

    /**
     * Safely classify why a presented Bearer token failed authentication without leaking credentials.
     *
     * @return array{error_code: string, message: string}|null
     */
    public function classifyExpiredBearer(?string $rawBearer): ?array
    {
        if (! is_string($rawBearer) || trim($rawBearer) === '') {
            return null;
        }

        $token = PersonalAccessToken::findToken($rawBearer);
        if (! $token) {
            return null;
        }

        if ($this->isWebDailyRecoveryToken($token)) {
            return [
                'error_code' => 'invalid_session_token',
                'message' => 'Token pemulihan tidak dapat digunakan secara langsung untuk akses API.',
            ];
        }

        if (! $this->isWebActiveToken($token)) {
            return null;
        }

        $dailyExpiresAt = $this->extractDailyExpiresAt($token);
        if ($dailyExpiresAt && $dailyExpiresAt->isPast()) {
            $familyId = $this->extractFamilyId($token);
            $this->revokeFamilyTokens($token->tokenable_type, $token->tokenable_id, $familyId);

            return [
                'error_code' => 'session_daily_expired',
                'message' => 'Batas sesi login harian (23.59 WIB) telah berakhir. Silakan masuk kembali dengan email dan kata sandi.',
            ];
        }

        if ($token->expires_at && $token->expires_at->isPast()) {
            return [
                'error_code' => 'session_idle_expired',
                'message' => 'Sesi aktif Anda berakhir karena tidak ada aktivitas selama 15 menit.',
            ];
        }

        return null;
    }

    public function makeDailyCookie(string $plainTextToken, Carbon $dailyExpiresAt, Request $request): Cookie
    {
        $isSecure = $this->resolveCookieSecure($request);
        $sameSite = $this->resolveCookieSameSite($request, $isSecure);
        $path = (string) config('durian.web_session.cookie_path', '/api/v1/auth');
        $domain = config('durian.web_session.cookie_domain');

        return new Cookie(
            name: $this->cookieName(),
            value: $plainTextToken,
            expire: $dailyExpiresAt->getTimestamp(),
            path: $path,
            domain: is_string($domain) && $domain !== '' ? $domain : null,
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: $sameSite,
        );
    }

    public function forgetDailyCookie(Request $request): Cookie
    {
        $isSecure = $this->resolveCookieSecure($request);
        $sameSite = $this->resolveCookieSameSite($request, $isSecure);
        $path = (string) config('durian.web_session.cookie_path', '/api/v1/auth');
        $domain = config('durian.web_session.cookie_domain');

        return new Cookie(
            name: $this->cookieName(),
            value: '',
            expire: 1,
            path: $path,
            domain: is_string($domain) && $domain !== '' ? $domain : null,
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: $sameSite,
        );
    }

    /**
     * @return array<string, mixed>
     */
    protected function formatSessionMetadata(Carbon $idleExpiresAt, Carbon $dailyExpiresAt): array
    {
        return [
            'mode' => 'web_daily',
            'timezone' => $this->timezone(),
            'idle_timeout_seconds' => $this->idleTimeoutMinutes() * 60,
            'idle_expires_at' => $idleExpiresAt->copy()->utc()->toISOString(),
            'daily_expires_at' => $dailyExpiresAt->copy()->utc()->toISOString(),
            'daily_expires_at_local' => $dailyExpiresAt->copy()->timezone($this->timezone())->format('Y-m-d H:i:s'),
        ];
    }

    protected function resolveCookieSecure(Request $request): bool
    {
        $configured = config('durian.web_session.cookie_secure');
        if ($configured !== null && $configured !== '') {
            return filter_var($configured, FILTER_VALIDATE_BOOLEAN);
        }

        return $request->isSecure();
    }

    protected function resolveCookieSameSite(Request $request, bool $isSecure): string
    {
        $configured = config('durian.web_session.cookie_same_site');
        if (is_string($configured) && trim($configured) !== '') {
            $normalized = strtolower(trim($configured));
            if ($normalized === 'none' && ! $isSecure) {
                return Cookie::SAMESITE_LAX;
            }

            return $normalized;
        }

        $origin = (string) $request->headers->get('Origin', '');
        if ($isSecure && $origin !== '') {
            $originHost = strtolower((string) parse_url($origin, PHP_URL_HOST));
            $apiHost = strtolower((string) $request->getHost());
            if ($originHost !== '' && $apiHost !== '' && $originHost !== $apiHost) {
                return Cookie::SAMESITE_NONE;
            }
        }

        return Cookie::SAMESITE_LAX;
    }
}
