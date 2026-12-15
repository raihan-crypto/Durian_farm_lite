<?php

namespace Tests\Feature;

use App\Models\Garden;
use App\Models\GardenOwner;
use App\Models\Owner;
use App\Models\Role;
use App\Models\User;
use App\Services\WebLoginSessionService;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Cookie;
use Tests\TestCase;

class WebLoginSessionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    protected function createUserWithRole(string $roleName, string $email): User
    {
        $user = User::create([
            'name' => 'User '.strtoupper($roleName),
            'email' => $email,
            'password' => Hash::make('SecretPass123!'),
            'is_active' => true,
        ]);

        $role = Role::where('name', $roleName)->firstOrFail();
        $user->roles()->attach($role->id);

        if ($roleName === 'petani') {
            $owner = Owner::create([
                'user_id' => $user->id,
                'owner_type' => 'individual',
                'name' => $user->name,
            ]);

            $garden = Garden::create([
                'name' => 'Kebun Sesi '.$user->name,
                'status' => 'active',
            ]);

            GardenOwner::create([
                'garden_id' => $garden->id,
                'owner_id' => $owner->id,
                'ownership_percentage' => 100,
                'start_date' => '2026-12-15',
            ]);
        }

        return $user;
    }

    protected function findCookie(array $cookies, string $name): ?Cookie
    {
        foreach ($cookies as $cookie) {
            if ($cookie instanceof Cookie && $cookie->getName() === $name) {
                return $cookie;
            }
        }

        return null;
    }

    public function test_web_login_creates_active_idle_session_and_httponly_daily_cookie_identically_for_super_admin_and_petani(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 10, 0, 0, 'Asia/Jakarta'));

        $expectedDailyIso = Carbon::create(2026, 12, 15, 23, 59, 59, 'Asia/Jakarta')->utc()->toISOString();
        $expectedIdleIso = Carbon::create(2026, 12, 15, 10, 15, 0, 'Asia/Jakarta')->utc()->toISOString();
        $cookieName = config('durian.web_session.cookie_name');

        foreach (['super_admin', 'petani'] as $roleName) {
            $user = $this->createUserWithRole($roleName, "{$roleName}-session@example.test");

            $login = $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'SecretPass123!',
                'device_name' => 'durian-farm-web',
            ]);

            $login->assertOk()
                ->assertJsonPath('data.session.mode', 'web_daily')
                ->assertJsonPath('data.session.timezone', 'Asia/Jakarta')
                ->assertJsonPath('data.session.idle_timeout_seconds', 900)
                ->assertJsonPath('data.session.idle_expires_at', $expectedIdleIso)
                ->assertJsonPath('data.session.daily_expires_at', $expectedDailyIso)
                ->assertJsonPath('data.expires_at', $expectedIdleIso);

            $dailyCookie = $this->findCookie($login->headers->getCookies(), $cookieName);
            $this->assertNotNull($dailyCookie, "Missing HttpOnly daily cookie for {$roleName}");
            $this->assertTrue($dailyCookie->isHttpOnly());
            $this->assertSame('/api/v1/auth', $dailyCookie->getPath());
            $this->assertSame(
                Carbon::create(2026, 12, 15, 23, 59, 59, 'Asia/Jakarta')->getTimestamp(),
                $dailyCookie->getExpiresTime(),
            );

            // Daily recovery cookie value must NEVER be exposed inside JSON response body.
            $this->assertStringNotContainsString($dailyCookie->getValue(), (string) $login->getContent());

            // Daily recovery token must NEVER be accepted as a direct API Bearer token.
            $blockedDirectUse = $this->withToken($dailyCookie->getValue())
                ->getJson('/api/v1/dashboard/summary');
            $blockedDirectUse->assertStatus(401)
                ->assertJsonPath('error_code', 'invalid_session_token')
                ->assertJsonMissingPath('data.territory');
        }
    }

    public function test_active_session_expires_after_15_minutes_idle_and_background_requests_do_not_extend_timeout(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 10, 0, 0, 'Asia/Jakarta'));
        $petani = $this->createUserWithRole('petani', 'idle-petani@example.test');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $petani->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $login->assertOk();

        $activeToken = (string) $login->json('data.token');
        $initialIdleIso = (string) $login->json('data.session.idle_expires_at');

        // 10 minutes later: automatic background request MUST NOT slide idle_expires_at.
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 10, 10, 0, 'Asia/Jakarta'));
        $bgRes = $this->withToken($activeToken)
            ->withHeader('X-Background-Request', '1')
            ->getJson('/api/v1/dashboard/summary');
        $bgRes->assertOk();
        $this->assertSame($initialIdleIso, $bgRes->headers->get('X-Session-Idle-Expires-At'));

        // At 10:15:01 WIB (15m 1s after login, despite background request at 10:10):
        // Server rejects protected request and returns NO protected data.
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 10, 15, 1, 'Asia/Jakarta'));
        $expiredRes = $this->withToken($activeToken)
            ->getJson('/api/v1/dashboard/summary');
        $expiredRes->assertStatus(401)
            ->assertJsonPath('error_code', 'session_idle_expired')
            ->assertJsonMissingPath('data');
    }

    public function test_genuine_user_activity_extends_idle_timeout_but_never_extends_daily_expiry(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 23, 40, 0, 'Asia/Jakarta'));
        $admin = $this->createUserWithRole('super_admin', 'midnight-admin@example.test');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $login->assertOk();

        $activeToken = (string) $login->json('data.token');
        $dailyIso = (string) $login->json('data.session.daily_expires_at');
        $this->assertSame(
            Carbon::create(2026, 12, 15, 23, 59, 59, 'Asia/Jakarta')->utc()->toISOString(),
            $dailyIso,
        );

        // User interacts at 23:50:00 WIB -> idle slides forward, but is strictly clamped to 23:59:59 WIB.
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 23, 50, 0, 'Asia/Jakarta'));
        $touch = $this->withToken($activeToken)
            ->postJson('/api/v1/auth/web-session/touch');
        $touch->assertOk()
            ->assertJsonPath('data.session.idle_expires_at', $dailyIso)
            ->assertJsonPath('data.session.daily_expires_at', $dailyIso);

        // Still valid at 23:59:58 WIB.
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 23, 59, 58, 'Asia/Jakarta'));
        $this->withToken($activeToken)
            ->getJson('/api/v1/auth/me')
            ->assertOk();

        // At 00:00:00 next day Asia/Jakarta -> strictly rejected even though user was active 2 seconds ago!
        Carbon::setTestNow(Carbon::create(2026, 12, 16, 0, 0, 0, 'Asia/Jakarta'));
        $afterMidnight = $this->withToken($activeToken)
            ->getJson('/api/v1/dashboard/summary');
        $afterMidnight->assertStatus(401)
            ->assertJsonPath('error_code', 'session_daily_expired')
            ->assertJsonMissingPath('data');
    }

    public function test_daily_recovery_restores_active_session_before_end_of_day_and_fails_after_23_59_59_jakarta(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 9, 0, 0, 'Asia/Jakarta'));
        $petani = $this->createUserWithRole('petani', 'recover-petani@example.test');
        $cookieName = config('durian.web_session.cookie_name');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $petani->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $login->assertOk();

        $oldActiveToken = (string) $login->json('data.token');
        $initialDailyIso = (string) $login->json('data.session.daily_expires_at');
        $dailyCookie = $this->findCookie($login->headers->getCookies(), $cookieName);
        $this->assertNotNull($dailyCookie);

        // Idle for 20 minutes -> old active token expires.
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 9, 20, 0, 'Asia/Jakarta'));
        $this->withToken($oldActiveToken)
            ->getJson('/api/v1/gardens')
            ->assertStatus(401)
            ->assertJsonPath('error_code', 'session_idle_expired');

        // Recover without credentials before 23:59:59 Asia/Jakarta.
        $recover = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/web-session/recover');
        $recover->assertOk()
            ->assertJsonPath('data.user.email', $petani->email)
            ->assertJsonPath('data.roles.0', 'petani')
            ->assertJsonPath('data.session.daily_expires_at', $initialDailyIso);

        $recoveredToken = (string) $recover->json('data.token');
        $this->assertNotSame($oldActiveToken, $recoveredToken);

        // Recovered active token works and maintains petani territory scope.
        $gardens = $this->withToken($recoveredToken)->getJson('/api/v1/gardens');
        $gardens->assertOk()->assertJsonCount(1, 'data.items');

        // After 23:59:59 Asia/Jakarta -> recovery is strictly denied and cookie is cleared.
        Carbon::setTestNow(Carbon::create(2026, 12, 16, 0, 0, 1, 'Asia/Jakarta'));
        $expiredRecover = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/web-session/recover');
        $expiredRecover->assertStatus(401)
            ->assertJsonPath('error_code', 'session_daily_expired')
            ->assertJsonMissingPath('data.token');

        $clearedCookie = $this->findCookie($expiredRecover->headers->getCookies(), $cookieName);
        $this->assertNotNull($clearedCookie);
        $this->assertLessThanOrEqual(time(), $clearedCookie->getExpiresTime());
    }

    public function test_manual_logout_revokes_active_tokens_across_tabs_and_daily_recovery_status(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 11, 0, 0, 'Asia/Jakarta'));
        $admin = $this->createUserWithRole('super_admin', 'logout-admin@example.test');
        $cookieName = config('durian.web_session.cookie_name');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $login->assertOk();

        $tabAToken = (string) $login->json('data.token');
        $dailyCookie = $this->findCookie($login->headers->getCookies(), $cookieName);
        $this->assertNotNull($dailyCookie);

        // Simulate Tab B obtaining an active token from the same browser daily cookie.
        $tabBRecover = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/web-session/recover');
        $tabBRecover->assertOk();
        $tabBToken = (string) $tabBRecover->json('data.token');

        // Manual logout from Tab A revokes BOTH Tab A, Tab B, AND daily recovery token.
        $logout = $this->withCredentials()
            ->withToken($tabAToken)
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/logout');
        $logout->assertOk();

        $clearedCookie = $this->findCookie($logout->headers->getCookies(), $cookieName);
        $this->assertNotNull($clearedCookie);
        $this->assertLessThanOrEqual(time(), $clearedCookie->getExpiresTime());

        // Reset Sanctum cached user guard between requests in the same test method.
        $this->app['auth']->forgetGuards();

        $this->withToken($tabAToken)->getJson('/api/v1/auth/me')->assertStatus(401);
        $this->withToken($tabBToken)->getJson('/api/v1/auth/me')->assertStatus(401);

        // Daily recovery must fail after manual logout even on the same day.
        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/web-session/recover')
            ->assertStatus(401)
            ->assertJsonPath('error_code', 'daily_recovery_unavailable');
    }

    public function test_deactivated_account_cannot_recover_daily_session_or_use_active_session(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 13, 0, 0, 'Asia/Jakarta'));
        $petani = $this->createUserWithRole('petani', 'deactivated-petani@example.test');
        $cookieName = config('durian.web_session.cookie_name');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $petani->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $login->assertOk();

        $activeToken = (string) $login->json('data.token');
        $dailyCookie = $this->findCookie($login->headers->getCookies(), $cookieName);
        $this->assertNotNull($dailyCookie);

        // Case 1: Eloquent deactivation triggers User model observer -> immediately revokes active & daily tokens.
        $petani->update(['is_active' => false]);
        $this->app['auth']->forgetGuards();

        $this->withToken($activeToken)
            ->getJson('/api/v1/dashboard/summary')
            ->assertStatus(401);

        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/web-session/recover')
            ->assertStatus(401)
            ->assertJsonMissingPath('data.token');

        // Case 2: Raw DB deactivation (bypassing Eloquent observer) -> middleware & recover still enforce 403 account_inactive & revoke!
        $petani2 = $this->createUserWithRole('petani', 'deactivated-petani-2@example.test');
        $login2 = $this->postJson('/api/v1/auth/login', [
            'email' => $petani2->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $activeToken2 = (string) $login2->json('data.token');
        $cookie2 = $this->findCookie($login2->headers->getCookies(), $cookieName);
        $this->assertNotNull($cookie2);

        DB::table('users')->where('id', $petani2->id)->update(['is_active' => false]);
        $this->app['auth']->forgetGuards();

        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $cookie2->getValue())
            ->postJson('/api/v1/auth/web-session/recover')
            ->assertStatus(403)
            ->assertJsonPath('error_code', 'account_inactive')
            ->assertJsonMissingPath('data.token');

        $this->assertSame(0, PersonalAccessToken::where('tokenable_id', $petani2->id)->count());
        $this->withToken($activeToken2)->getJson('/api/v1/dashboard/summary')->assertStatus(401);
    }

    public function test_mobile_sanctum_tokens_remain_unaffected_by_web_idle_and_daily_limits(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 23, 50, 0, 'Asia/Jakarta'));
        $petani = $this->createUserWithRole('petani', 'mobile-petani@example.test');
        $cookieName = config('durian.web_session.cookie_name');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $petani->email,
            'password' => 'SecretPass123!',
            'device_name' => 'flutter-mobile-app',
        ]);
        $login->assertOk()
            ->assertJsonMissingPath('data.session');

        $this->assertNull($this->findCookie($login->headers->getCookies(), $cookieName));

        $mobileToken = (string) $login->json('data.token');

        // Move past both 15-minute idle AND midnight Asia/Jakarta (2 days later): mobile token still works!
        Carbon::setTestNow(Carbon::create(2026, 12, 17, 12, 0, 0, 'Asia/Jakarta'));
        $this->app['auth']->forgetGuards();

        $this->withToken($mobileToken)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', $petani->email);
    }

    public function test_expire_active_session_revokes_only_active_token_and_preserves_daily_recovery(): void
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 15, 14, 0, 0, 'Asia/Jakarta'));
        $admin = $this->createUserWithRole('super_admin', 'expire-active-admin@example.test');
        $cookieName = config('durian.web_session.cookie_name');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $admin->email,
            'password' => 'SecretPass123!',
            'device_name' => 'durian-farm-web',
        ]);
        $activeToken = (string) $login->json('data.token');
        $dailyCookie = $this->findCookie($login->headers->getCookies(), $cookieName);
        $this->assertNotNull($dailyCookie);

        $this->withToken($activeToken)
            ->postJson('/api/v1/auth/web-session/expire-active')
            ->assertOk();

        $this->app['auth']->forgetGuards();

        // Active token is immediately invalid.
        $this->withToken($activeToken)->getJson('/api/v1/auth/me')->assertStatus(401);

        // Daily recovery cookie still works before 23:59:59 WIB.
        $recover = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $dailyCookie->getValue())
            ->postJson('/api/v1/auth/web-session/recover');
        $recover->assertOk()
            ->assertJsonPath('data.user.email', $admin->email)
            ->assertJsonPath('data.roles.0', 'super_admin');

        $this->assertTrue(
            PersonalAccessToken::where('tokenable_id', $admin->id)
                ->get()
                ->contains(fn (PersonalAccessToken $t) => app(WebLoginSessionService::class)->isWebDailyRecoveryToken($t))
        );
    }
}
