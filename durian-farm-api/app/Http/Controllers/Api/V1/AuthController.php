<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\LoginRequest;
use App\Http\Requests\Api\V1\RegisterRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\Block;
use App\Models\Garden;
use App\Models\GardenOwner;
use App\Models\Organization;
use App\Models\Owner;
use App\Models\Role;
use App\Models\User;
use App\Models\Village;
use App\Services\WebLoginSessionService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    use ApiResponse;

    public function __construct(protected WebLoginSessionService $webSessions) {}

    /**
     * Public privacy-safe options for web self-registration (villages, approved blocks, allowed roles).
     */
    public function registrationOptions(): JsonResponse
    {
        $villages = Village::query()
            ->select(['id', 'name', 'village_code', 'district', 'regency', 'province'])
            ->orderBy('name')
            ->get();

        $blocks = Block::query()
            ->select(['id', 'village_id', 'name', 'block_code'])
            ->where(function ($q) {
                $q->whereNull('approval_status')->orWhere('approval_status', 'approved');
            })
            ->orderBy('block_code')
            ->orderBy('name')
            ->get();

        return $this->successResponse([
            'villages' => $villages,
            'blocks' => $blocks,
            'roles' => [
                [
                    'value' => 'petani',
                    'label' => 'Petani',
                    'description' => 'Mengelola kebun dalam cakupan akun, pohon durian, aktivitas perawatan, dan laporan hasil panen.',
                ],
            ],
        ], 'Opsi registrasi berhasil dimuat');
    }

    /**
     * Self-register a new `petani` user (account-first, with optional initial garden onboarding).
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $requestedRole = (string) ($validated['role'] ?? 'petani');

        $roleModel = $this->resolveRegistrationRole($requestedRole);
        if (! $roleModel) {
            return $this->errorResponse(
                'Konfigurasi peran belum tersedia di server. Hubungi administrator.',
                422
            );
        }

        // Validate block belongs to selected village when both existing IDs are provided
        if (! empty($validated['block_id']) && ! empty($validated['village_id'])) {
            $existingBlock = Block::find($validated['block_id']);
            if ($existingBlock && $existingBlock->village_id !== $validated['village_id']) {
                return $this->errorResponse(
                    'Blok yang dipilih tidak berada pada desa yang dipilih.',
                    422,
                    ['block_id' => ['Blok yang dipilih tidak berada pada desa yang dipilih.']]
                );
            }
        }

        $defaultOrgId = Organization::query()->orderBy('created_at')->value('id');

        $result = DB::transaction(function () use ($validated, $roleModel, $defaultOrgId) {
            $user = User::create([
                'organization_id' => $defaultOrgId,
                'village_id' => null,
                'name' => trim($validated['name']),
                'email' => strtolower(trim($validated['email'])),
                'phone' => $validated['phone'] ?? null,
                'password' => Hash::make($validated['password']),
                'is_active' => true,
            ]);

            $user->roles()->syncWithoutDetaching([$roleModel->id]);

            $owner = Owner::create([
                'user_id' => $user->id,
                'owner_type' => $validated['owner_type'] ?? 'individual',
                'name' => $user->name,
                'phone' => $user->phone,
                'address' => $validated['address'] ?? null,
            ]);

            $onboarding = [
                'owner_id' => $owner->id,
                'village_id' => null,
                'block_id' => null,
                'garden_id' => null,
            ];

            // Account-first flow (PRD_KEBUN_DAN_WILAYAH §4.1): only create initial territory when garden is explicitly provided
            if (! empty($validated['garden']['name'])) {
                // 1. Resolve or create Village
                if (! empty($validated['village_id'])) {
                    $village = Village::findOrFail($validated['village_id']);
                } else {
                    $villageData = $validated['village'] ?? [];
                    $village = Village::create([
                        'name' => trim((string) ($villageData['name'] ?? '')),
                        'district' => isset($villageData['district']) && trim((string) $villageData['district']) !== ''
                            ? trim((string) $villageData['district'])
                            : null,
                        'regency' => isset($villageData['regency']) && trim((string) $villageData['regency']) !== ''
                            ? trim((string) $villageData['regency'])
                            : null,
                        'province' => isset($villageData['province']) && trim((string) $villageData['province']) !== ''
                            ? trim((string) $villageData['province'])
                            : null,
                    ]);
                }

                // 2. Resolve or create Block inside Village
                if (! empty($validated['block_id'])) {
                    $block = Block::findOrFail($validated['block_id']);
                } else {
                    $blockData = $validated['block'] ?? [];
                    $block = Block::create([
                        'village_id' => $village->id,
                        'name' => trim((string) ($blockData['name'] ?? '')),
                        'area_hectares' => $blockData['area_hectares'] ?? null,
                        'description' => $blockData['description'] ?? null,
                        'approval_status' => 'approved',
                    ]);
                }

                // 3. Create Garden inside Block
                $gardenData = $validated['garden'];
                $garden = Garden::create([
                    'block_id' => $block->id,
                    'name' => trim((string) $gardenData['name']),
                    'ownership_type' => $gardenData['ownership_type'] ?? 'individual',
                    'area_hectares' => $gardenData['area_hectares'] ?? null,
                    'address' => $gardenData['address'] ?? ($validated['address'] ?? null),
                    'description' => $gardenData['description'] ?? null,
                    'status' => 'active',
                ]);

                // 4. Link Owner -> Garden ownership (100% active)
                GardenOwner::create([
                    'garden_id' => $garden->id,
                    'owner_id' => $owner->id,
                    'ownership_percentage' => 100,
                    'start_date' => Carbon::today()->toDateString(),
                    'end_date' => null,
                ]);

                $onboarding = [
                    'owner_id' => $owner->id,
                    'village_id' => $village->id,
                    'block_id' => $block->id,
                    'garden_id' => $garden->id,
                ];
            }

            return [
                'user' => $user,
                'onboarding' => $onboarding,
            ];
        });

        // Invalidate dashboard summary caches for the organization & global scope
        if ($defaultOrgId) {
            Cache::put("org:{$defaultOrgId}:last_mutation_time", time(), 86400);
        }
        Cache::put('org:global:last_mutation_time', time(), 86400);

        /** @var User $user */
        $user = $result['user']->load(['roles.permissions', 'organization']);

        $deviceName = $validated['device_name'] ?? 'durian-farm-web';

        if ($this->webSessions->isWebClientRequest($request, $deviceName)) {
            $webSession = $this->webSessions->createWebSession($user, $request, $deviceName);

            return $this->successResponse([
                'token' => $webSession['token'],
                'token_type' => 'Bearer',
                'expires_at' => $webSession['expires_at']->toISOString(),
                'session' => $webSession['session'],
                'user' => new UserResource($user),
                'roles' => $user->roles->pluck('name'),
                'permissions' => $user->roles->flatMap->permissions->pluck('name')->unique()->values(),
                'onboarding' => $result['onboarding'],
            ], 'Registrasi berhasil', 201)->withCookie($webSession['cookie']);
        }

        $expirationMinutes = config('sanctum.expiration');
        $expiresAt = is_numeric($expirationMinutes) && (int) $expirationMinutes > 0
            ? now()->addMinutes((int) $expirationMinutes)
            : null;

        $token = $user->createToken($deviceName, ['*'], $expiresAt)->plainTextToken;

        return $this->successResponse([
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt?->toISOString(),
            'user' => new UserResource($user),
            'roles' => $user->roles->pluck('name'),
            'permissions' => $user->roles->flatMap->permissions->pluck('name')->unique()->values(),
            'onboarding' => $result['onboarding'],
        ], 'Registrasi berhasil', 201);
    }

    /**
     * Resolve the Role model for self-registration (`petani`, with `owner` alias fallback).
     */
    protected function resolveRegistrationRole(string $requestedRole): ?Role
    {
        $candidates = match ($requestedRole) {
            'petani', 'owner' => ['petani', 'owner'],
            default => [],
        };

        foreach ($candidates as $roleName) {
            $role = Role::where('name', $roleName)->first();
            if ($role) {
                return $role;
            }
        }

        return null;
    }

    /**
     * Authenticate user and return an API token.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $user = User::with(['roles.permissions', 'organization'])
            ->where('email', $request->email)
            ->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return $this->errorResponse('Kredensial yang diberikan tidak cocok dengan data kami.', 401);
        }

        if (! $user->is_active) {
            return $this->errorResponse('Akun Anda dinonaktifkan. Silakan hubungi administrator.', 403);
        }

        $deviceName = (string) $request->input('device_name', 'api-client');

        if ($this->webSessions->isWebClientRequest($request, $deviceName)) {
            $webSession = $this->webSessions->createWebSession($user, $request, $deviceName);

            return $this->successResponse([
                'token' => $webSession['token'],
                'token_type' => 'Bearer',
                'expires_at' => $webSession['expires_at']->toISOString(),
                'session' => $webSession['session'],
                'user' => new UserResource($user),
                'roles' => $user->roles->pluck('name'),
                'permissions' => $user->roles->flatMap->permissions->pluck('name')->unique()->values(),
            ], 'Login berhasil')->withCookie($webSession['cookie']);
        }

        $expirationMinutes = config('sanctum.expiration');
        $expiresAt = is_numeric($expirationMinutes) && (int) $expirationMinutes > 0
            ? now()->addMinutes((int) $expirationMinutes)
            : null;

        $token = $user->createToken($deviceName, ['*'], $expiresAt)->plainTextToken;

        return $this->successResponse([
            'token' => $token,
            'token_type' => 'Bearer',
            'expires_at' => $expiresAt?->toISOString(),
            'user' => new UserResource($user),
            'roles' => $user->roles->pluck('name'),
            'permissions' => $user->roles->flatMap->permissions->pluck('name')->unique()->values(),
        ], 'Login berhasil');
    }

    /**
     * Log the user out (revoke current token and, for web sessions, the daily recovery credential).
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $currentToken = $user?->currentAccessToken();

        if ($currentToken instanceof PersonalAccessToken && $this->webSessions->isWebActiveToken($currentToken)) {
            $forgetCookie = $this->webSessions->revokeManualLogout($request, $user);

            return $this->successResponse(null, 'Logout berhasil')->withCookie($forgetCookie);
        }

        if ($user && $currentToken) {
            $currentToken->delete();
        }

        if ($request->cookie($this->webSessions->cookieName()) !== null) {
            $forgetCookie = $this->webSessions->revokeManualLogout($request, $user);

            return $this->successResponse(null, 'Logout berhasil')->withCookie($forgetCookie);
        }

        return $this->successResponse(null, 'Logout berhasil');
    }

    /**
     * Get the authenticated user profile.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['roles.permissions', 'organization', 'farmerProfile']);
        $currentToken = $user->currentAccessToken();
        $sessionMeta = $currentToken instanceof PersonalAccessToken
            ? $this->webSessions->sessionMetadataForToken($currentToken)
            : null;

        $payload = [
            'user' => new UserResource($user),
            'roles' => $user->roles->pluck('name'),
            'permissions' => $user->roles->flatMap->permissions->pluck('name')->unique()->values(),
            'is_farmer' => $user->farmerProfile !== null,
        ];

        if ($sessionMeta !== null) {
            $payload['session'] = $sessionMeta;
        }

        return $this->successResponse($payload, 'Profil pengguna berhasil diambil');
    }

    /**
     * Recover an active web session without credentials when the server-verified
     * HttpOnly daily authentication cookie is still valid (before 23:59:59 Asia/Jakarta).
     */
    public function recoverWebSession(Request $request): JsonResponse
    {
        $result = $this->webSessions->recoverFromCookie($request);

        if (! $result['ok']) {
            $response = response()->json([
                'success' => false,
                'error_code' => $result['error_code'] ?? 'daily_recovery_unavailable',
                'message' => $result['message'],
            ], $result['status']);

            if (isset($result['cookie'])) {
                return $response->withCookie($result['cookie']);
            }

            return $response;
        }

        /** @var User $user */
        $user = $result['user'];

        return $this->successResponse([
            'token' => $result['token'],
            'token_type' => 'Bearer',
            'expires_at' => $result['expires_at']->toISOString(),
            'session' => $result['session'],
            'user' => new UserResource($user),
            'roles' => $user->roles->pluck('name'),
            'permissions' => $user->roles->flatMap->permissions->pluck('name')->unique()->values(),
            'is_farmer' => $user->farmerProfile !== null,
        ], $result['message']);
    }

    /**
     * Explicitly extend the active web session idle timeout on genuine user interaction
     * without extending the hard daily boundary.
     */
    public function touchWebSession(Request $request): JsonResponse
    {
        $currentToken = $request->user()?->currentAccessToken();
        if (! ($currentToken instanceof PersonalAccessToken) || ! $this->webSessions->isWebActiveToken($currentToken)) {
            return $this->successResponse(['session' => null], 'Sesi aktif diverifikasi');
        }

        $sessionMeta = $this->webSessions->slideIdleTimeout($currentToken);
        if ($sessionMeta === null) {
            return response()->json([
                'success' => false,
                'error_code' => 'session_daily_expired',
                'message' => 'Batas sesi login harian (23.59 WIB) telah berakhir. Silakan masuk kembali dengan email dan kata sandi.',
            ], 401)->withCookie($this->webSessions->forgetDailyCookie($request));
        }

        return $this->successResponse([
            'session' => $sessionMeta,
        ], 'Aktivitas sesi berhasil diperbarui');
    }

    /**
     * Revoke only the active web session token(s) on idle timeout while preserving the
     * HttpOnly daily authentication cookie until 23:59:59 Asia/Jakarta.
     */
    public function expireActiveWebSession(Request $request): JsonResponse
    {
        $currentToken = $request->user()?->currentAccessToken();
        if ($currentToken instanceof PersonalAccessToken && $this->webSessions->isWebActiveToken($currentToken)) {
            $this->webSessions->expireActiveSessionFamily($currentToken);
        }

        return $this->successResponse(null, 'Sesi aktif diakhiri karena tidak ada aktivitas');
    }

    /**
     * Revoke the entire web session family (active + daily recovery) even when the active
     * Bearer token has already idle-expired, clearing the HttpOnly daily cookie.
     */
    public function logoutWebSession(Request $request): JsonResponse
    {
        $forgetCookie = $this->webSessions->revokeManualLogout($request);

        return $this->successResponse(null, 'Sesi login harian berhasil dicabut')->withCookie($forgetCookie);
    }
}
