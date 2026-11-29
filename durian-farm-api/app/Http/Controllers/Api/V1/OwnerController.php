<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\OwnerRequest;
use App\Http\Resources\Api\V1\OwnerResource;
use App\Models\Owner;
use App\Services\TerritoryScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnerController extends Controller
{
    use ApiResponse;

    public function __construct(protected TerritoryScopeService $territoryScope) {}

    protected function denyUnlessSuperAdmin(Request $request): ?JsonResponse
    {
        $user = $request->user();
        if (! $user || ! $user->hasRole('super_admin')) {
            return $this->errorResponse('Halaman dan data master Petani hanya dapat diakses oleh Super Admin', 403);
        }

        return null;
    }

    /**
     * Display a listing of garden owners.
     */
    public function index(Request $request): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $query = Owner::query()->withCount('gardenOwners');

        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($request->user());
        if ($accessibleGardenIds !== null) {
            $user = $request->user();
            $query->where(function (Builder $q) use ($accessibleGardenIds, $user) {
                $q->where('user_id', $user->id);
                if (! empty($accessibleGardenIds)) {
                    $q->orWhereHas('gardenOwners', fn (Builder $go) => $go->whereIn('garden_id', $accessibleGardenIds));
                }
            });
        }

        if ($request->filled('owner_type')) {
            $query->where('owner_type', $request->string('owner_type')->toString());
        }

        if ($request->filled('search')) {
            $search = $request->string('search')->toString();
            $query->where(function (Builder $q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('address', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);
        $owners = $query->orderBy('name')->paginate($perPage);

        return $this->successResponse([
            'items' => OwnerResource::collection($owners->items()),
            'pagination' => [
                'current_page' => $owners->currentPage(),
                'last_page' => $owners->lastPage(),
                'per_page' => $owners->perPage(),
                'total' => $owners->total(),
            ],
        ], 'Daftar pemilik kebun berhasil dimuat');
    }

    /**
     * Store a newly created garden owner.
     */
    public function store(OwnerRequest $request): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $data = $request->validated();
        $data['owner_type'] = $data['owner_type'] ?? 'individual';

        $owner = Owner::create($data);
        $owner->loadCount('gardenOwners');

        return $this->successResponse(
            new OwnerResource($owner),
            'Pemilik kebun berhasil dibuat',
            201
        );
    }

    /**
     * Display the specified garden owner with owned gardens.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $owner = Owner::query()
            ->with([
                'gardenOwners' => fn ($q) => $q->with('garden.block.village')->orderByDesc('start_date'),
            ])
            ->withCount('gardenOwners')
            ->find($id);

        if (! $owner) {
            return $this->errorResponse('Pemilik kebun tidak ditemukan', 404);
        }

        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($request->user());
        if ($accessibleGardenIds !== null) {
            $isSelfOwner = $owner->user_id !== null && $owner->user_id === $request->user()->id;
            $hasAccessibleGarden = ! empty($accessibleGardenIds)
                && $owner->gardenOwners->pluck('garden_id')->intersect($accessibleGardenIds)->isNotEmpty();

            if (! $isSelfOwner && ! $hasAccessibleGarden) {
                return $this->errorResponse('Anda tidak memiliki akses ke data pemilik kebun ini', 403);
            }
        }

        return $this->successResponse(new OwnerResource($owner), 'Detail pemilik kebun berhasil dimuat');
    }

    /**
     * Update the specified garden owner.
     */
    public function update(OwnerRequest $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $owner = Owner::find($id);

        if (! $owner) {
            return $this->errorResponse('Pemilik kebun tidak ditemukan', 404);
        }

        $owner->update($request->validated());
        $owner->loadCount('gardenOwners');

        return $this->successResponse(new OwnerResource($owner), 'Pemilik kebun berhasil diperbarui');
    }

    /**
     * Remove the specified garden owner if not linked to any garden.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        if ($denied = $this->denyUnlessSuperAdmin($request)) {
            return $denied;
        }

        $owner = Owner::find($id);

        if (! $owner) {
            return $this->errorResponse('Pemilik kebun tidak ditemukan', 404);
        }

        if ($owner->gardenOwners()->exists()) {
            return $this->errorResponse('Pemilik kebun tidak dapat dihapus karena masih terhubung dengan data kepemilikan kebun', 422);
        }

        $owner->delete();

        return $this->successResponse(null, 'Pemilik kebun berhasil dihapus');
    }
}
