<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\HarvestDetail;
use App\Models\HarvestRecord;
use App\Models\HarvestSale;
use App\Models\HarvestSaleItem;
use App\Services\TerritoryScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class HarvestSaleController extends Controller
{
    use ApiResponse;

    public function __construct(protected TerritoryScopeService $territoryScope) {}

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'garden_id' => ['nullable', 'uuid'],
            'status' => ['nullable', Rule::in(['draft', 'confirmed', 'void'])],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
            'search' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = HarvestSale::query()->with([
            'garden:id,name',
            'recorder:id,name',
            'items.tree:id,tree_code,tree_identity_number,tree_name',
            'items.harvestDetail:id,fruit_grade',
        ]);

        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($request->user());
        if ($accessibleGardenIds !== null) {
            if (empty($accessibleGardenIds)) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('garden_id', $accessibleGardenIds);
            }
        }

        if ($request->filled('garden_id')) {
            $query->where('garden_id', $request->string('garden_id')->toString());
        }
        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }
        if ($request->filled('from_date')) {
            $query->whereDate('sale_date', '>=', $request->string('from_date')->toString());
        }
        if ($request->filled('to_date')) {
            $query->whereDate('sale_date', '<=', $request->string('to_date')->toString());
        }
        if ($request->filled('search')) {
            $search = $request->string('search')->toString();
            $query->where(function (Builder $q) use ($search) {
                $q->where('reference_no', 'like', "%{$search}%")
                    ->orWhere('buyer_name', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%");
            });
        }

        $confirmedSummary = (clone $query)
            ->reorder()
            ->where('status', 'confirmed')
            ->selectRaw('COUNT(id) as confirmed_count, COALESCE(SUM(total_gross_idr), 0) as gross_revenue_idr')
            ->first();

        $confirmedCount = (int) ($confirmedSummary->confirmed_count ?? 0);
        $grossRevenueIdr = $confirmedCount > 0 ? round((float) $confirmedSummary->gross_revenue_idr, 2) : null;

        $perPage = min(max((int) $request->input('per_page', 20), 1), 100);
        $sales = $query->orderByDesc('sale_date')->orderByDesc('created_at')->paginate($perPage);

        return $this->successResponse([
            'items' => $sales->items(),
            'summary' => [
                'confirmed_count' => $confirmedCount,
                'gross_revenue_idr' => $grossRevenueIdr,
            ],
            'pagination' => [
                'current_page' => $sales->currentPage(),
                'last_page' => $sales->lastPage(),
                'per_page' => $sales->perPage(),
                'total' => $sales->total(),
            ],
        ], 'Daftar penjualan panen berhasil dimuat');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'garden_id' => ['required', 'uuid', 'exists:gardens,id'],
            'sale_date' => ['required', 'date'],
            'status' => ['nullable', Rule::in(['draft', 'confirmed'])],
            'reference_no' => ['nullable', 'string', 'max:80'],
            'buyer_name' => ['nullable', 'string', 'max:150'],
            'notes' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.harvest_record_id' => ['required', 'uuid', 'exists:harvest_records,id'],
            'items.*.harvest_detail_id' => ['nullable', 'uuid', 'exists:harvest_details,id'],
            'items.*.unit' => ['required', Rule::in(['kg', 'buah'])],
            'items.*.quantity_sold' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price_idr' => ['required', 'numeric', 'min:0'],
        ]);

        if (! $this->territoryScope->canAccessGarden($request->user(), $data['garden_id'])) {
            return $this->errorResponse('Anda tidak memiliki akses untuk mencatat penjualan pada kebun ini', 403);
        }

        $status = $data['status'] ?? 'confirmed';

        $sale = DB::transaction(function () use ($data, $request, $status): HarvestSale {
            $computedItems = $this->validateAndComputeItems(
                $data['garden_id'],
                $data['items'],
                $status === 'confirmed'
            );

            $totalGross = '0.00';
            foreach ($computedItems as $item) {
                $totalGross = $this->decimalAdd($totalGross, $item['line_total_idr']);
            }

            $sale = HarvestSale::create([
                'garden_id' => $data['garden_id'],
                'sale_date' => $data['sale_date'],
                'status' => $status,
                'reference_no' => $data['reference_no'] ?? null,
                'buyer_name' => $data['buyer_name'] ?? null,
                'notes' => $data['notes'] ?? null,
                'total_gross_idr' => $totalGross,
                'recorded_by' => $request->user()?->id,
                'confirmed_at' => $status === 'confirmed' ? now() : null,
            ]);

            foreach ($computedItems as $item) {
                $sale->items()->create($item);
            }

            return $sale->load([
                'garden:id,name',
                'recorder:id,name',
                'items.tree:id,tree_code,tree_identity_number,tree_name',
                'items.harvestDetail:id,fruit_grade',
            ]);
        });

        return $this->successResponse($sale, 'Transaksi penjualan berhasil dicatat', 201);
    }

    public function confirm(Request $request, string $id): JsonResponse
    {
        $sale = HarvestSale::with('items')->find($id);
        if (! $sale) {
            return $this->errorResponse('Transaksi penjualan tidak ditemukan', 404);
        }
        if (! $this->territoryScope->canAccessGarden($request->user(), $sale->garden_id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke transaksi penjualan ini', 403);
        }
        if ($sale->status === 'confirmed') {
            return $this->successResponse($sale, 'Transaksi penjualan sudah dikonfirmasi');
        }
        if ($sale->status === 'void') {
            return $this->errorResponse('Transaksi yang sudah dibatalkan tidak dapat dikonfirmasi', 422);
        }

        $sale = DB::transaction(function () use ($sale): HarvestSale {
            $locked = HarvestSale::with('items')->whereKey($sale->id)->lockForUpdate()->firstOrFail();
            $rawItems = $locked->items->map(fn (HarvestSaleItem $it) => [
                'harvest_record_id' => $it->harvest_record_id,
                'harvest_detail_id' => $it->harvest_detail_id,
                'unit' => $it->unit,
                'quantity_sold' => $it->quantity_sold,
                'unit_price_idr' => $it->unit_price_idr,
            ])->all();

            $this->validateAndComputeItems($locked->garden_id, $rawItems, true, $locked->id);

            $locked->update([
                'status' => 'confirmed',
                'confirmed_at' => now(),
            ]);

            return $locked->fresh([
                'garden:id,name',
                'recorder:id,name',
                'items.tree:id,tree_code,tree_identity_number,tree_name',
                'items.harvestDetail:id,fruit_grade',
            ]);
        });

        return $this->successResponse($sale, 'Transaksi penjualan berhasil dikonfirmasi');
    }

    public function void(Request $request, string $id): JsonResponse
    {
        $sale = HarvestSale::find($id);
        if (! $sale) {
            return $this->errorResponse('Transaksi penjualan tidak ditemukan', 404);
        }
        if (! $this->territoryScope->canAccessGarden($request->user(), $sale->garden_id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke transaksi penjualan ini', 403);
        }
        if ($sale->status === 'void') {
            return $this->successResponse($sale, 'Transaksi penjualan sudah dibatalkan');
        }

        $sale->update([
            'status' => 'void',
            'voided_at' => now(),
        ]);

        return $this->successResponse(
            $sale->fresh(['garden:id,name', 'recorder:id,name', 'items.tree:id,tree_code,tree_identity_number,tree_name']),
            'Transaksi penjualan berhasil dibatalkan'
        );
    }

    /**
     * Lock referenced harvest records, verify garden/detail integrity,
     * enforce remaining available quantities for kg/buah separately, and compute line totals.
     *
     * @param  array<int, array<string, mixed>>  $rawItems
     * @return array<int, array<string, mixed>>
     */
    protected function validateAndComputeItems(
        string $gardenId,
        array $rawItems,
        bool $checkStock,
        ?string $excludeSaleId = null
    ): array {
        $recordIds = collect($rawItems)->pluck('harvest_record_id')->unique()->sort()->values()->all();
        $records = HarvestRecord::query()
            ->with('tree:id,tree_code,tree_identity_number,tree_name')
            ->whereIn('id', $recordIds)
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        $detailIds = collect($rawItems)->pluck('harvest_detail_id')->filter()->unique()->sort()->values()->all();
        $details = empty($detailIds)
            ? collect()
            : HarvestDetail::query()->whereIn('id', $detailIds)->lockForUpdate()->get()->keyBy('id');

        $bucketTotals = [];
        $computed = [];

        foreach ($rawItems as $idx => $raw) {
            $record = $records->get($raw['harvest_record_id']);
            if (! $record || $record->garden_id !== $gardenId) {
                throw ValidationException::withMessages([
                    "items.{$idx}.harvest_record_id" => 'Hasil panen tidak ditemukan pada kebun yang dipilih.',
                ]);
            }

            $detail = null;
            if (! empty($raw['harvest_detail_id'])) {
                $detail = $details->get($raw['harvest_detail_id']);
                if (! $detail || $detail->harvest_record_id !== $record->id) {
                    throw ValidationException::withMessages([
                        "items.{$idx}.harvest_detail_id" => 'Rincian grade tidak cocok dengan hasil panen yang dipilih.',
                    ]);
                }
            }

            $unit = (string) $raw['unit'];
            $qty = (float) $raw['quantity_sold'];
            if ($unit === 'buah' && abs($qty - round($qty)) > 0.0001) {
                throw ValidationException::withMessages([
                    "items.{$idx}.quantity_sold" => 'Kuantitas satuan buah harus berupa bilangan bulat.',
                ]);
            }

            $bucketKey = $record->id.':'.($detail?->id ?? 'all').':'.$unit;
            $bucketTotals[$bucketKey] = ($bucketTotals[$bucketKey] ?? 0.0) + $qty;

            if ($checkStock) {
                $available = $detail
                    ? ($unit === 'kg' ? (float) $detail->weight_kg : (float) $detail->fruit_count)
                    : ($unit === 'kg' ? (float) $record->total_weight_kg : (float) $record->fruit_count);

                $alreadySold = (float) HarvestSaleItem::query()
                    ->join('harvest_sales', 'harvest_sale_items.sale_id', '=', 'harvest_sales.id')
                    ->where('harvest_sales.status', 'confirmed')
                    ->whereNull('harvest_sales.deleted_at')
                    ->when($excludeSaleId !== null, fn ($q) => $q->where('harvest_sales.id', '!=', $excludeSaleId))
                    ->where('harvest_sale_items.harvest_record_id', $record->id)
                    ->where('harvest_sale_items.unit', $unit)
                    ->when(
                        $detail !== null,
                        fn ($q) => $q->where('harvest_sale_items.harvest_detail_id', $detail->id)
                    )
                    ->sum('harvest_sale_items.quantity_sold');

                $remaining = max(0.0, $available - $alreadySold);
                if ($bucketTotals[$bucketKey] - $remaining > 0.0005) {
                    $treeLabel = $record->tree?->tree_name ?: $record->tree?->tree_identity_number ?: $record->tree?->tree_code ?: 'Pohon';
                    $gradeLabel = $detail ? " ({$detail->fruit_grade})" : '';
                    throw ValidationException::withMessages([
                        "items.{$idx}.quantity_sold" => "Kuantitas terjual {$treeLabel}{$gradeLabel} melebihi sisa panen tersedia ({$remaining} {$unit}).",
                    ]);
                }
            }

            $priceStr = number_format((float) $raw['unit_price_idr'], 2, '.', '');
            $qtyStr = number_format($qty, 3, '.', '');
            $lineTotal = $this->decimalMul($qtyStr, $priceStr);

            $computed[] = [
                'harvest_record_id' => $record->id,
                'harvest_detail_id' => $detail?->id,
                'tree_id' => $record->tree_id,
                'unit' => $unit,
                'quantity_sold' => $qtyStr,
                'unit_price_idr' => $priceStr,
                'line_total_idr' => $lineTotal,
            ];
        }

        return $computed;
    }

    protected function decimalMul(string $a, string $b): string
    {
        if (function_exists('bcmul')) {
            return bcmul($a, $b, 2);
        }

        return number_format(round((float) $a * (float) $b, 2), 2, '.', '');
    }

    protected function decimalAdd(string $a, string $b): string
    {
        if (function_exists('bcadd')) {
            return bcadd($a, $b, 2);
        }

        return number_format(round((float) $a + (float) $b, 2), 2, '.', '');
    }
}
