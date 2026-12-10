<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\VillageRequest;
use App\Http\Resources\Api\V1\VillageResource;
use App\Models\Block;
use App\Models\Tree;
use App\Models\User;
use App\Models\Village;
use App\Services\TerritoryCodeService;
use App\Services\TerritoryScopeService;
use App\Support\BanyumasRegionData;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class VillageController extends Controller
{
    use ApiResponse;

    public function __construct(protected TerritoryScopeService $territoryScope) {}

    protected function denyUnlessSuperAdmin(Request $request): ?JsonResponse
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('super_admin')) {
            return $this->errorResponse('Halaman dan pengelolaan master Desa hanya dapat diakses oleh Super Admin', 403);
        }

        return null;
    }

    /**
     * Structured, versioned administrative reference catalog for Kabupaten Banyumas
     * (Provinsi -> Kabupaten/Kota -> Kecamatan -> Desa) per FR-TG-01 & FR-TG-02.
     */
    public function referenceCatalog(Request $request): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }
        $districts = [];
        foreach (BanyumasRegionData::DISTRICTS as $districtName => $villages) {
            $districtCode = BanyumasRegionData::DISTRICT_CODES[$districtName] ?? BanyumasRegionData::UNKNOWN_DISTRICT_CODE;
            $districts[] = [
                'code' => $districtCode,
                'name' => $districtName,
                'villages' => array_map(static fn (array $v): array => [
                    'code' => $v['code'],
                    'name' => $v['name'],
                    'village_code' => "{$districtCode}.{$v['code']}",
                ], $villages),
            ];
        }

        return $this->successResponse([
            'source' => 'Kemendagri Kode & Data Wilayah Administrasi Pemerintahan (33.02 Kabupaten Banyumas)',
            'version' => '33.02-banyumas-v1',
            'effective_date' => '2025-01-01',
            'provinces' => [
                [
                    'code' => '33',
                    'name' => BanyumasRegionData::PROVINCE,
                    'regencies' => [
                        [
                            'code' => '33.02',
                            'name' => BanyumasRegionData::REGENCY,
                            'districts' => $districts,
                        ],
                    ],
                ],
            ],
        ], 'Katalog referensi wilayah Kabupaten Banyumas berhasil dimuat');
    }

    /**
     * Hierarchical canonical territory options for Petani "Lengkapi data" flow
     * (Provinsi -> Kabupaten/Kota -> Kecamatan -> Desa).
     */
    public function completionOptions(TerritoryCodeService $codeService): JsonResponse
    {
        return $this->successResponse([
            'provinces' => $codeService->mergedCompletionCatalog(),
        ], 'Opsi wilayah kanonik berhasil dimuat');
    }

    /**
     * Resolve a canonical village by ID or full administrative hierarchy (never by name alone),
     * lazily & idempotently ensure its 30 default blocks (Blok 01-30), and return approved blocks.
     */
    public function resolveVillageBlocks(Request $request, TerritoryCodeService $codeService): JsonResponse
    {
        $validated = $request->validate([
            'village_id' => ['nullable', 'uuid', 'exists:villages,id'],
            'province' => ['required_without:village_id', 'nullable', 'string', 'max:150'],
            'regency' => ['required_without:village_id', 'nullable', 'string', 'max:150'],
            'district' => ['required_without:village_id', 'nullable', 'string', 'max:150'],
            'village_name' => ['required_without:village_id', 'nullable', 'string', 'max:150'],
        ]);

        if (! empty($validated['village_id'])) {
            $village = Village::find($validated['village_id']);
            if ($village) {
                $codeService->ensureDefaultBlocksForVillage($village);
            }
        } else {
            $village = $codeService->resolveOrCreateCanonicalVillage(
                (string) $validated['province'],
                (string) $validated['regency'],
                (string) $validated['district'],
                (string) $validated['village_name']
            );
        }

        if (! $village) {
            return $this->errorResponse('Desa kanonik tidak ditemukan untuk wilayah administratif yang dipilih.', 422);
        }

        $blocks = Block::query()
            ->where('village_id', $village->id)
            ->where(function (Builder $q) {
                $q->whereNull('approval_status')->orWhere('approval_status', 'approved');
            })
            ->orderBy('block_code')
            ->orderBy('name')
            ->get(['id', 'village_id', 'name', 'block_code']);

        return $this->successResponse([
            'village' => [
                'id' => $village->id,
                'name' => $village->name,
                'village_code' => $village->village_code,
                'district' => $village->district,
                'regency' => $village->regency,
                'province' => $village->province,
            ],
            'blocks' => $blocks,
        ], 'Daftar blok desa berhasil dimuat');
    }

    /**
     * Display a listing of villages with block, garden, and tree counts.
     */
    public function index(Request $request): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $user = $request->user();
        $query = $this->baseVillageQuery($user);

        $accessibleVillageIds = $this->territoryScope->getAccessibleVillageIds($user);
        if ($accessibleVillageIds !== null) {
            $query->whereIn('villages.id', $accessibleVillageIds);
        }

        if ($request->filled('search')) {
            $search = $request->string('search')->toString();
            $query->where(function (Builder $q) use ($search) {
                $q->where('villages.name', 'like', "%{$search}%")
                    ->orWhere('villages.district', 'like', "%{$search}%")
                    ->orWhere('villages.regency', 'like', "%{$search}%")
                    ->orWhere('villages.province', 'like', "%{$search}%");
            });
        }

        if ($request->filled('district')) {
            $query->where('villages.district', 'like', '%'.$request->string('district')->toString().'%');
        }

        if ($request->filled('regency')) {
            $query->where('villages.regency', 'like', '%'.$request->string('regency')->toString().'%');
        }

        if ($request->filled('province')) {
            $query->where('villages.province', 'like', '%'.$request->string('province')->toString().'%');
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);
        $villages = $query->orderBy('villages.name')->paginate($perPage);

        return $this->successResponse([
            'items' => VillageResource::collection($villages->items()),
            'pagination' => [
                'current_page' => $villages->currentPage(),
                'last_page' => $villages->lastPage(),
                'per_page' => $villages->perPage(),
                'total' => $villages->total(),
            ],
        ], 'Daftar desa berhasil dimuat');
    }

    /**
     * Store a newly created village.
     */
    public function store(VillageRequest $request): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $village = DB::transaction(fn () => Village::create($request->validated()));
        $village = $this->baseVillageQuery($request->user())->find($village->id);

        return $this->successResponse(
            new VillageResource($village),
            'Desa berhasil dibuat beserta 30 master blok awal (01-30)',
            201
        );
    }

    /**
     * Display the specified village with its blocks and counts.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $user = $request->user();
        $accessibleBlockIds = $this->territoryScope->getAccessibleBlockIds($user);
        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($user);

        $village = $this->baseVillageQuery($user)
            ->with([
                'blocks' => function ($query) use ($accessibleBlockIds, $accessibleGardenIds) {
                    if ($accessibleBlockIds !== null) {
                        $query->whereIn('blocks.id', $accessibleBlockIds);
                    }
                    $query
                        ->withCount([
                            'gardens' => function (Builder $gq) use ($accessibleGardenIds) {
                                if ($accessibleGardenIds !== null) {
                                    $gq->whereIn('gardens.id', $accessibleGardenIds);
                                }
                            },
                            'trees' => function (Builder $tq) use ($accessibleGardenIds) {
                                if ($accessibleGardenIds !== null) {
                                    $tq->whereIn('gardens.id', $accessibleGardenIds);
                                }
                            },
                        ])
                        ->orderBy('block_code')
                        ->orderBy('name');
                },
            ])
            ->find($id);

        if (! $village) {
            return $this->errorResponse('Desa tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessVillage($user, $village->id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke desa ini', 403);
        }

        return $this->successResponse(new VillageResource($village), 'Detail desa berhasil dimuat');
    }

    /**
     * Update the specified village.
     */
    public function update(VillageRequest $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $village = Village::find($id);

        if (! $village) {
            return $this->errorResponse('Desa tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessVillage($request->user(), $village->id)) {
            return $this->errorResponse('Anda tidak memiliki akses untuk mengubah desa ini', 403);
        }

        $village->update($request->validated());
        $village = $this->baseVillageQuery($request->user())->find($village->id);

        return $this->successResponse(new VillageResource($village), 'Desa berhasil diperbarui');
    }

    /**
     * Remove the specified village if it has no gardens.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $village = Village::find($id);

        if (! $village) {
            return $this->errorResponse('Desa tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessVillage($request->user(), $village->id)) {
            return $this->errorResponse('Anda tidak memiliki akses untuk menghapus desa ini', 403);
        }

        if ($village->gardens()->exists()) {
            return $this->errorResponse('Desa tidak dapat dihapus karena masih memiliki kebun terdaftar', 422);
        }

        DB::transaction(function () use ($village): void {
            $village->blocks()->get()->each->delete();
            $village->delete();
        });

        return $this->successResponse(null, 'Desa berhasil dihapus');
    }

    /**
     * Base query for Village including scoped blocks, gardens, and trees counts without N+1 queries.
     *
     * @return Builder<Village>
     */
    protected function baseVillageQuery(?User $user = null): Builder
    {
        $accessibleBlockIds = $user ? $this->territoryScope->getAccessibleBlockIds($user) : null;
        $accessibleGardenIds = $user ? $this->territoryScope->getAccessibleGardenIds($user) : null;

        $treesSubquery = Tree::query()
            ->selectRaw('COUNT(*)')
            ->join('gardens', 'trees.garden_id', '=', 'gardens.id')
            ->join('blocks', 'gardens.block_id', '=', 'blocks.id')
            ->whereNull('gardens.deleted_at')
            ->whereNull('blocks.deleted_at')
            ->whereColumn('blocks.village_id', 'villages.id');

        if ($accessibleGardenIds !== null) {
            $treesSubquery->whereIn('gardens.id', $accessibleGardenIds);
        }

        return Village::query()
            ->select('villages.*')
            ->withCount([
                'blocks' => function (Builder $q) use ($accessibleBlockIds) {
                    if ($accessibleBlockIds !== null) {
                        $q->whereIn('blocks.id', $accessibleBlockIds);
                    }
                },
                'gardens' => function (Builder $q) use ($accessibleGardenIds) {
                    if ($accessibleGardenIds !== null) {
                        $q->whereIn('gardens.id', $accessibleGardenIds);
                    }
                },
            ])
            ->addSelect([
                'trees_count' => $treesSubquery,
            ]);
    }
}
