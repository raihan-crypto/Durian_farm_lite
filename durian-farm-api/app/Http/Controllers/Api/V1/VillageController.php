<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\VillageCoordinatesRequest;
use App\Http\Requests\Api\V1\VillageRequest;
use App\Http\Resources\Api\V1\VillageResource;
use App\Models\Block;
use App\Models\Tree;
use App\Models\User;
use App\Models\Village;
use App\Services\TerritoryCatalogService;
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
     * Paginated, searchable, parent-scoped national territory catalog query.
     * Prevents loading the entire national dataset into the browser at once.
     */
    public function catalog(Request $request, TerritoryCatalogService $catalogService): JsonResponse
    {
        $validated = $request->validate([
            'level' => ['required', 'in:province,regency,district,village'],
            'parent_code' => ['nullable', 'string', 'max:30'],
            'search' => ['nullable', 'string', 'max:150'],
            'search_by' => ['nullable', 'in:name,all'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $paginator = $catalogService->queryLevel(
            $validated['level'],
            $validated['parent_code'] ?? null,
            $validated['search'] ?? null,
            (int) ($validated['per_page'] ?? 50),
            ($validated['search_by'] ?? 'all') !== 'name'
        );

        $paths = $catalogService->administrativePaths($paginator->items());

        return $this->successResponse([
            'items' => collect($paginator->items())->map(fn ($item) => [
                'id' => $item->id,
                'level' => $item->level,
                'code' => $item->code,
                'parent_code' => $item->parent_code,
                'name' => $item->name,
                'administrative_path' => $paths[$item->id] ?? '—',
                'source' => $item->source,
                'version' => $item->version,
            ])->values(),
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ], 'Katalog referensi wilayah berhasil dimuat');
    }

    /**
     * Paginated, parent-scoped territory filter options restricted strictly to
     * territories that have used operational gardens within the user's scope.
     */
    public function operationalFilterOptions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'level' => ['required', 'in:province,regency,district,village,block'],
            'province' => ['nullable', 'string', 'max:150'],
            'regency' => ['nullable', 'string', 'max:150'],
            'district' => ['nullable', 'string', 'max:150'],
            'village_id' => ['nullable', 'uuid'],
            'search' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $level = $validated['level'];
        $perPage = (int) ($validated['per_page'] ?? 50);
        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($request->user());

        $scopeGardens = function (Builder $gq) use ($accessibleGardenIds): void {
            if ($accessibleGardenIds !== null) {
                $gq->whereIn('gardens.id', $accessibleGardenIds);
            }
        };

        if ($level === 'block') {
            $query = Block::query()->whereHas('gardens', $scopeGardens);

            if (! empty($validated['village_id'])) {
                $query->where('village_id', $validated['village_id']);
            }
            if (! empty($validated['province']) || ! empty($validated['regency']) || ! empty($validated['district'])) {
                $query->whereHas('village', function (Builder $vq) use ($validated): void {
                    if (! empty($validated['province'])) {
                        $vq->where('province', $validated['province']);
                    }
                    if (! empty($validated['regency'])) {
                        $vq->where('regency', $validated['regency']);
                    }
                    if (! empty($validated['district'])) {
                        $vq->where('district', $validated['district']);
                    }
                });
            }
            if (! empty($validated['search'])) {
                $query->where('blocks.name', 'like', '%'.trim($validated['search']).'%');
            }

            $paginator = $query->orderBy('blocks.block_code')->orderBy('blocks.name')->paginate($perPage);
            $items = collect($paginator->items())->map(fn (Block $b) => [
                'id' => $b->id,
                'value' => $b->id,
                'name' => $b->name,
                'village_id' => $b->village_id,
            ])->values();
        } else {
            $villageQuery = Village::query()
                ->whereHas('blocks', fn (Builder $bq) => $bq->whereHas('gardens', $scopeGardens));

            if (! empty($validated['province'])) {
                $villageQuery->where('villages.province', $validated['province']);
            }
            if (! empty($validated['regency'])) {
                $villageQuery->where('villages.regency', $validated['regency']);
            }
            if (! empty($validated['district'])) {
                $villageQuery->where('villages.district', $validated['district']);
            }

            if ($level === 'village') {
                if (! empty($validated['search'])) {
                    $villageQuery->where('villages.name', 'like', '%'.trim($validated['search']).'%');
                }
                $paginator = $villageQuery->orderBy('villages.name')->paginate($perPage);
                $items = collect($paginator->items())->map(fn (Village $v) => [
                    'id' => $v->id,
                    'value' => $v->id,
                    'name' => $v->name,
                ])->values();
            } else {
                $column = "villages.{$level}";
                $villageQuery->whereNotNull($column)->where($column, '!=', '');
                if (! empty($validated['search'])) {
                    $villageQuery->where($column, 'like', '%'.trim($validated['search']).'%');
                }
                $paginator = $villageQuery
                    ->select("{$column} as name")
                    ->groupBy($column)
                    ->orderBy($column)
                    ->paginate($perPage);
                $items = collect($paginator->items())->map(fn ($row) => [
                    'id' => (string) $row->name,
                    'value' => (string) $row->name,
                    'name' => (string) $row->name,
                ])->values();
            }
        }

        return $this->successResponse([
            'items' => $items,
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ], 'Opsi wilayah operasional berhasil dimuat');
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
            'reference_code' => ['nullable', 'string', 'max:30'],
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
                (string) $validated['village_name'],
                $validated['reference_code'] ?? null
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

        // Operational filter: by default show only Villages that have at least one Block used by a non-deleted Garden
        if ($request->boolean('operational_only', true)) {
            $query->whereHas('gardens');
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
     * Set or update the representative weather coordinates of a Village (Super Admin only).
     */
    public function updateCoordinates(VillageCoordinatesRequest $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $village = Village::find($id);

        if (! $village) {
            return $this->errorResponse('Desa tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessVillage($request->user(), $village->id)) {
            return $this->errorResponse('Anda tidak memiliki akses untuk mengubah koordinat desa ini', 403);
        }

        $validated = $request->validated();
        $source = isset($validated['coordinate_source']) && trim((string) $validated['coordinate_source']) !== ''
            ? trim((string) $validated['coordinate_source'])
            : 'Input manual Super Admin';

        $village->update([
            'latitude' => round((float) $validated['latitude'], 7),
            'longitude' => round((float) $validated['longitude'], 7),
            'coordinate_source' => $source,
        ]);

        $village = $this->baseVillageQuery($request->user())->find($village->id);

        return $this->successResponse(
            new VillageResource($village),
            'Koordinat perwakilan Desa berhasil diperbarui'
        );
    }

    /**
     * Clear the representative weather coordinates of a Village (Super Admin only).
     */
    public function deleteCoordinates(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $village = Village::find($id);

        if (! $village) {
            return $this->errorResponse('Desa tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessVillage($request->user(), $village->id)) {
            return $this->errorResponse('Anda tidak memiliki akses untuk menghapus koordinat desa ini', 403);
        }

        $village->update([
            'latitude' => null,
            'longitude' => null,
            'coordinate_source' => null,
        ]);

        $village = $this->baseVillageQuery($request->user())->find($village->id);

        return $this->successResponse(
            new VillageResource($village),
            'Koordinat perwakilan Desa berhasil dihapus'
        );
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
