<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\CareActivityRequest;
use App\Http\Resources\Api\V1\CareActivityResource;
use App\Models\AgriculturalProduct;
use App\Models\CareActivity;
use App\Models\CareActivityItem;
use App\Models\Garden;
use App\Models\Tree;
use App\Services\TerritoryScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Illuminate\Validation\Rule;

class CareActivityController extends Controller
{
    use ApiResponse;

    public function __construct(protected TerritoryScopeService $territoryScope) {}

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'activity_type' => ['nullable', Rule::in(['watering', 'fertilization', 'pruning'])],
            'target_type' => ['nullable', Rule::in(['tree', 'garden'])],
            'garden_id' => ['nullable', 'uuid'],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
            'search' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = CareActivity::query()->with([
            'garden:id,name',
            'tree:id,garden_id,tree_code,tree_identity_number,tree_name',
            'recorder:id,name',
            'items.product:id,name',
        ]);

        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($request->user());
        if ($accessibleGardenIds !== null) {
            $query->whereIn('garden_id', $accessibleGardenIds);
        }

        if ($request->filled('activity_type')) {
            $query->where('activity_type', $request->string('activity_type')->toString());
        }
        if ($request->filled('garden_id')) {
            $query->where('garden_id', $request->string('garden_id')->toString());
        }
        if ($request->filled('target_type')) {
            $request->string('target_type')->toString() === 'tree'
                ? $query->whereNotNull('tree_id')
                : $query->whereNull('tree_id');
        }
        if ($request->filled('from_date')) {
            $query->whereDate('activity_date', '>=', $request->string('from_date')->toString());
        }
        if ($request->filled('to_date')) {
            $query->whereDate('activity_date', '<=', $request->string('to_date')->toString());
        }
        if ($request->filled('search')) {
            $search = $request->string('search')->toString();
            $query->where(function (Builder $builder) use ($search) {
                $builder->whereHas('garden', fn (Builder $garden) => $garden->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('tree', fn (Builder $tree) => $tree
                        ->where('tree_code', 'like', "%{$search}%")
                        ->orWhere('tree_identity_number', 'like', "%{$search}%")
                        ->orWhere('tree_name', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);
        $records = $query->orderByDesc('activity_date')->orderByDesc('id')->paginate($perPage);

        return $this->successResponse([
            'items' => CareActivityResource::collection($records->items()),
            'pagination' => [
                'current_page' => $records->currentPage(),
                'last_page' => $records->lastPage(),
                'per_page' => $records->perPage(),
                'total' => $records->total(),
            ],
        ], 'Riwayat aktivitas perawatan berhasil dimuat');
    }

    public function store(CareActivityRequest $request): JsonResponse
    {
        $data = $request->validated();
        $garden = Garden::query()->findOrFail($data['garden_id']);

        if (! $this->territoryScope->canAccessGarden($request->user(), $garden->id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke kebun ini', 403);
        }

        if (($data['target_type'] === 'tree')) {
            $tree = Tree::query()->findOrFail($data['tree_id']);
            if ($tree->garden_id !== $garden->id) {
                throw ValidationException::withMessages([
                    'tree_id' => 'Pohon yang dipilih tidak berada di kebun tersebut.',
                ]);
            }
        }

        $items = $data['items'] ?? [];
        if ($data['activity_type'] === 'fertilization') {
            $products = AgriculturalProduct::query()->whereIn('id', collect($items)->pluck('product_id'))->get()->keyBy('id');
            if ($products->count() !== collect($items)->pluck('product_id')->unique()->count()) {
                throw ValidationException::withMessages(['items' => 'Salah satu produk tidak tersedia.']);
            }
            if ($products->contains(fn (AgriculturalProduct $product) => ! $product->is_active)) {
                throw ValidationException::withMessages(['items' => 'Produk nonaktif tidak dapat digunakan untuk catatan baru.']);
            }
        }

        $record = DB::transaction(function () use ($data, $items, $request) {
            $record = CareActivity::query()->create([
                'activity_type' => $data['activity_type'],
                'garden_id' => $data['garden_id'],
                'tree_id' => $data['target_type'] === 'tree' ? $data['tree_id'] : null,
                'activity_date' => $data['activity_date'],
                'method' => $data['method'] ?? null,
                'amount' => $data['amount'] ?? null,
                'unit' => $data['unit'] ?? null,
                'dosage_notes' => $data['dosage_notes'] ?? null,
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $request->user()->id,
            ]);

            foreach ($items as $item) {
                CareActivityItem::query()->create([
                    'care_activity_id' => $record->id,
                    'product_id' => $item['product_id'],
                    'quantity' => $item['quantity'],
                    'unit' => $item['unit'] ?? null,
                    'notes' => $item['notes'] ?? null,
                ]);
            }

            return $record->load([
                'garden:id,name',
                'tree:id,garden_id,tree_code,tree_identity_number,tree_name',
                'recorder:id,name',
                'items.product:id,name',
            ]);
        });

        return $this->successResponse(new CareActivityResource($record), 'Aktivitas perawatan berhasil dicatat', 201);
    }
}
