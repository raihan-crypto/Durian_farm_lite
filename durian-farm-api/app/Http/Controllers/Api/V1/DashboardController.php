<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Block;
use App\Models\Farmer;
use App\Models\FertilizationRecord;
use App\Models\FloweringRecord;
use App\Models\FruitDevelopmentRecord;
use App\Models\Garden;
use App\Models\HarvestRecord;
use App\Models\HarvestSale;
use App\Models\HarvestSession;
use App\Models\Owner;
use App\Models\SprayingRecord;
use App\Models\SyncLog;
use App\Models\Tree;
use App\Models\TreeMeasurement;
use App\Models\Village;
use App\Services\TerritoryScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    use ApiResponse;

    /**
     * Cache duration for dashboard aggregated summaries (5 minutes).
     */
    public const DASHBOARD_CACHE_TTL_SECONDS = 300;

    public function __construct(protected TerritoryScopeService $territoryScope) {}

    /**
     * Aggregated plantation dashboard summary scoped to user's territory access (SRS 9.1 & 11.3).
     * Employs tenant-scoped caching and optimized index-backed aggregation queries.
     */
    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();
        $orgId = $user?->organization_id ?? 'global';

        $accessibleVillageIds = $this->territoryScope->getAccessibleVillageIds($user);
        $accessibleBlockIds = $this->territoryScope->getAccessibleBlockIds($user);
        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($user);

        $isAdmin = $user && $user->hasRole('super_admin');
        $canViewSales = $user && ($isAdmin || $user->hasPermission('sales.view'));
        $roleKey = ($isAdmin ? 'admin' : 'scoped').($canViewSales ? ':sales' : ':nosales');
        $mutationTime = max(
            (int) Cache::get("org:{$orgId}:last_mutation_time", 0),
            (int) Cache::get('org:global:last_mutation_time', 0)
        );
        $scopeHash = md5(json_encode([$roleKey, $user?->id, $accessibleVillageIds, $accessibleBlockIds, $accessibleGardenIds]));
        $cacheKey = "org:{$orgId}:dashboard:summary:v3:{$scopeHash}:{$mutationTime}";

        if ($request->boolean('fresh')) {
            Cache::forget($cacheKey);
        }

        $summaryData = Cache::remember($cacheKey, self::DASHBOARD_CACHE_TTL_SECONDS, function () use (
            $user,
            $isAdmin,
            $canViewSales,
            $accessibleVillageIds,
            $accessibleBlockIds,
            $accessibleGardenIds
        ) {
            $villagesCount = Village::query()
                ->when($accessibleVillageIds !== null, fn ($q) => $q->whereIn('id', $accessibleVillageIds))
                ->count();

            $blocksCount = Block::query()
                ->when($accessibleBlockIds !== null, fn ($q) => $q->whereIn('id', $accessibleBlockIds))
                ->count();

            $gardensBase = Garden::query()
                ->when($accessibleGardenIds !== null, fn ($q) => $q->whereIn('id', $accessibleGardenIds));

            $incompleteLocationGardensCount = (clone $gardensBase)
                ->whereNull('block_id')
                ->count();

            $gardensCount = (clone $gardensBase)->count();
            $totalAreaM2 = (clone $gardensBase)
                ->selectRaw('COALESCE(SUM(COALESCE(area_m2, area_hectares * 10000, 0)), 0) as total_area_m2')
                ->value('total_area_m2');

            $treesBase = Tree::query()
                ->when($accessibleGardenIds !== null, fn ($q) => $q->whereIn('garden_id', $accessibleGardenIds));

            $treesCount = (clone $treesBase)->count();

            $treesMissingPlantingDataCount = (clone $treesBase)
                ->whereNull('planted_at')
                ->whereNull('planting_age_months')
                ->count();

            $treesByStatus = (clone $treesBase)
                ->selectRaw('status, COUNT(*) as total')
                ->groupBy('status')
                ->pluck('total', 'status')
                ->map(fn ($count) => (int) $count);

            $treesByVariety = DB::table('trees')
                ->leftJoin('durian_varieties', 'trees.variety_id', '=', 'durian_varieties.id')
                ->when($accessibleGardenIds !== null, function ($q) use ($accessibleGardenIds) {
                    if (empty($accessibleGardenIds)) {
                        $q->whereRaw('1 = 0');
                    } else {
                        $q->whereIn('trees.garden_id', $accessibleGardenIds);
                    }
                })
                ->selectRaw('COALESCE(durian_varieties.name, "Belum Ditentukan") as variety_name, COUNT(trees.id) as total')
                ->groupBy('durian_varieties.name')
                ->orderByDesc('total')
                ->get()
                ->map(fn ($row) => [
                    'variety' => $row->variety_name,
                    'total' => (int) $row->total,
                ])
                ->values();

            $since30Days = Carbon::now()->subDays(30);

            // Optimized activity query helper avoiding deep nested subqueries
            $treeIdSub = $accessibleGardenIds !== null
                ? Tree::query()->whereIn('garden_id', $accessibleGardenIds)->select('id')
                : null;

            $scopeByTree = fn ($q) => $treeIdSub !== null ? $q->whereIn('tree_id', $treeIdSub) : $q;

            $activitiesLast30Days = [
                'measurements' => $scopeByTree(TreeMeasurement::query())->where('measured_at', '>=', $since30Days)->count(),
                'fertilizations' => $scopeByTree(FertilizationRecord::query())->where('activity_date', '>=', $since30Days)->count(),
                'sprayings' => $scopeByTree(SprayingRecord::query())->where('activity_date', '>=', $since30Days)->count(),
                'flowerings' => $scopeByTree(FloweringRecord::query())->where('flowering_date', '>=', $since30Days->toDateString())->count(),
                'fruit_developments' => $scopeByTree(FruitDevelopmentRecord::query())->where('observation_date', '>=', $since30Days->toDateString())->count(),
            ];

            $harvestStats = HarvestRecord::query()
                ->when($accessibleGardenIds !== null, fn ($q) => $q->whereIn('garden_id', $accessibleGardenIds))
                ->selectRaw('COUNT(id) as total_records, COALESCE(SUM(fruit_count), 0) as total_fruits, COALESCE(SUM(total_weight_kg), 0) as total_weight_kg')
                ->first();

            // Actors count scoped per PRD_SISTEM_DURIAN_FARM §4.6 & PRODUCT_DESIGN_SPEC §9
            $ownersCount = $isAdmin
                ? Owner::query()->count()
                : ($accessibleGardenIds !== null
                    ? (empty($accessibleGardenIds)
                        ? ($user?->ownerProfile ? 1 : 0)
                        : Owner::query()->whereHas('gardenOwners', fn ($q) => $q->whereIn('garden_id', $accessibleGardenIds))->count())
                    : 0);

            $farmersCount = $isAdmin
                ? Farmer::query()->count()
                : ($accessibleGardenIds !== null
                    ? (empty($accessibleGardenIds)
                        ? 0
                        : Farmer::query()->where(function ($q) use ($accessibleGardenIds, $accessibleBlockIds) {
                            $q->whereHas('gardenFarmers', fn ($sq) => $sq->whereIn('garden_id', $accessibleGardenIds));
                            if (! empty($accessibleBlockIds)) {
                                $q->orWhereHas('blockFarmers', fn ($sq) => $sq->whereIn('block_id', $accessibleBlockIds));
                            }
                        })->count())
                    : 0);

            // Harvest trend from latest 8 sessions (with explicit date & unit)
            $harvestTrend = HarvestSession::query()
                ->when($accessibleGardenIds !== null, function ($q) use ($accessibleGardenIds) {
                    if (empty($accessibleGardenIds)) {
                        $q->whereRaw('1 = 0');
                    } else {
                        $q->whereIn('garden_id', $accessibleGardenIds);
                    }
                })
                ->with('garden:id,name')
                ->withSum('records', 'total_weight_kg')
                ->withSum('records', 'fruit_count')
                ->orderByDesc('harvest_date')
                ->limit(8)
                ->get()
                ->reverse()
                ->values()
                ->map(fn (HarvestSession $s) => [
                    'session_id' => $s->id,
                    'session_name' => $s->session_name,
                    'garden_name' => $s->garden?->name,
                    'harvest_date' => $s->harvest_date?->toDateString(),
                    'total_fruits' => (int) ($s->records_sum_fruit_count ?? 0),
                    'total_weight_kg' => round((float) ($s->records_sum_total_weight_kg ?? 0), 3),
                ]);

            // Latest 5 harvest records
            $latestHarvests = HarvestRecord::query()
                ->when($accessibleGardenIds !== null, function ($q) use ($accessibleGardenIds) {
                    if (empty($accessibleGardenIds)) {
                        $q->whereRaw('1 = 0');
                    } else {
                        $q->whereIn('garden_id', $accessibleGardenIds);
                    }
                })
                ->with(['tree:id,tree_code,tree_name,variety_id', 'tree.variety:id,name', 'garden:id,name', 'session:id,harvest_date,session_name'])
                ->latest()
                ->limit(5)
                ->get()
                ->map(fn (HarvestRecord $r) => [
                    'id' => $r->id,
                    'harvest_date' => $r->session?->harvest_date?->toDateString() ?? $r->created_at?->toDateString(),
                    'garden_name' => $r->garden?->name,
                    'tree_code' => $r->tree?->tree_code,
                    'tree_name' => $r->tree?->tree_name,
                    'variety_name' => $r->tree?->variety?->name,
                    'fruit_count' => (int) $r->fruit_count,
                    'total_weight_kg' => round((float) $r->total_weight_kg, 3),
                ])
                ->values();

            // Sync status summary strictly for authorized admins
            $syncStatus = null;
            if ($isAdmin) {
                $syncCounts = SyncLog::query()
                    ->selectRaw('sync_status, COUNT(*) as total')
                    ->groupBy('sync_status')
                    ->pluck('total', 'sync_status');

                $lastSyncedAt = SyncLog::query()->max('synced_at') ?? SyncLog::query()->max('created_at');

                $syncStatus = [
                    'synced_count' => (int) ($syncCounts['synced'] ?? $syncCounts['success'] ?? 0),
                    'failed_count' => (int) ($syncCounts['failed'] ?? 0),
                    'conflict_count' => (int) ($syncCounts['conflict'] ?? 0),
                    'last_synced_at' => $lastSyncedAt ? Carbon::parse($lastSyncedAt)->toISOString() : null,
                ];
            }

            // Gross revenue from confirmed actual sales only (never estimated from unsold harvest)
            $revenue = null;
            if ($canViewSales) {
                $salesStats = HarvestSale::query()
                    ->when($accessibleGardenIds !== null, function ($q) use ($accessibleGardenIds) {
                        if (empty($accessibleGardenIds)) {
                            $q->whereRaw('1 = 0');
                        } else {
                            $q->whereIn('garden_id', $accessibleGardenIds);
                        }
                    })
                    ->where('status', 'confirmed')
                    ->selectRaw('COUNT(id) as confirmed_count, COALESCE(SUM(total_gross_idr), 0) as gross_idr')
                    ->first();

                $confirmedSalesCount = (int) ($salesStats->confirmed_count ?? 0);
                if ($confirmedSalesCount > 0) {
                    $revenue = [
                        'gross_idr' => round((float) $salesStats->gross_idr, 2),
                        'confirmed_sales_count' => $confirmedSalesCount,
                    ];
                }
            }

            return [
                'territory' => [
                    'villages_count' => $villagesCount,
                    'blocks_count' => $blocksCount,
                    'gardens_count' => $gardensCount,
                    'incomplete_location_gardens_count' => $incompleteLocationGardensCount,
                    'total_area_m2' => round((float) ($totalAreaM2 ?? 0), 2),
                    'trees_count' => $treesCount,
                    'trees_missing_planting_data_count' => $treesMissingPlantingDataCount,
                ],
                'actors' => [
                    'owners_count' => (int) $ownersCount,
                    'farmers_count' => (int) $farmersCount,
                ],
                'trees_by_status' => $treesByStatus,
                'trees_by_variety' => $treesByVariety,
                'activities_last_30_days' => $activitiesLast30Days,
                'harvest_totals' => [
                    'total_records' => (int) ($harvestStats->total_records ?? 0),
                    'total_fruits' => (int) ($harvestStats->total_fruits ?? 0),
                    'total_weight_kg' => round((float) ($harvestStats->total_weight_kg ?? 0), 3),
                ],
                'harvest_trend' => $harvestTrend,
                'latest_harvests' => $latestHarvests,
                'revenue' => $revenue,
                'sync_status' => $syncStatus,
            ];
        });

        return $this->successResponse($summaryData, 'Ringkasan dashboard berhasil dimuat');
    }
}
