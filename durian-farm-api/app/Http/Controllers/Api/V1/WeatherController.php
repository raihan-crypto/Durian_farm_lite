<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\WeatherProviderException;
use App\Http\Controllers\Controller;
use App\Jobs\FetchGardenWeatherJob;
use App\Models\Garden;
use App\Models\MonitoringArea;
use App\Models\WeatherRecord;
use App\Services\BmkgWeatherProvider;
use App\Services\TerritoryScopeService;
use App\Services\WeatherService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Throwable;

class WeatherController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected WeatherService $weatherService,
        protected TerritoryScopeService $territoryScope,
    ) {}

    /**
     * List active non-expired weather records scoped to user's accessible gardens.
     * Legacy Google Weather records and expired BMKG cache rows are pruned.
     */
    public function index(Request $request): JsonResponse
    {
        $this->weatherService->pruneExpiredWeatherRecords();

        $freshBmkgCutoff = Carbon::now()->subMinutes($this->weatherService->cacheTtlMinutes());

        $query = WeatherRecord::query()
            ->with(['garden.block.village:id,name,reference_code', 'monitoringArea:id,name'])
            ->where(function ($q) use ($freshBmkgCutoff): void {
                $q->where('source', '!=', WeatherService::LEGACY_GOOGLE_SOURCE)
                    ->where(function ($sub) use ($freshBmkgCutoff): void {
                        $sub->where('source', '!=', BmkgWeatherProvider::SOURCE_NAME)
                            ->orWhereNull('source')
                            ->orWhere('created_at', '>', $freshBmkgCutoff);
                    });
            });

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

        if ($request->filled('monitoring_area_id')) {
            $query->where('monitoring_area_id', $request->string('monitoring_area_id')->toString());
        }

        if ($request->filled('from_date')) {
            $query->whereDate('recorded_at', '>=', $request->string('from_date')->toString());
        }

        if ($request->filled('to_date')) {
            $query->whereDate('recorded_at', '<=', $request->string('to_date')->toString());
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);
        $records = $query->orderByDesc('recorded_at')->paginate($perPage);

        return $this->successResponse([
            'items' => collect($records->items())
                ->map(fn (WeatherRecord $r) => $this->weatherService->formatRecordPayload($r, true))
                ->values(),
            'pagination' => [
                'current_page' => $records->currentPage(),
                'last_page' => $records->lastPage(),
                'per_page' => $records->perPage(),
                'total' => $records->total(),
            ],
        ], 'Data cuaca aktif berhasil dimuat');
    }

    /**
     * Return nearest BMKG forecast period for a garden via its Village's verified adm4 code
     * (Garden -> Block -> Village). Clients never supply coordinates or arbitrary adm4 codes.
     */
    public function latest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'garden_id' => ['required_without:monitoring_area_id', 'nullable', 'uuid', 'exists:gardens,id'],
            'monitoring_area_id' => ['nullable', 'uuid', 'exists:monitoring_areas,id'],
            'refresh' => ['sometimes', 'boolean'],
        ]);

        $area = ! empty($validated['monitoring_area_id'])
            ? MonitoringArea::with('garden')->find($validated['monitoring_area_id'])
            : null;
        $garden = $area?->garden ?? Garden::find($validated['garden_id']);

        if (! $garden) {
            return $this->errorResponse('Kebun tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $garden->id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke data cuaca kebun ini', 403);
        }

        try {
            $payload = $this->weatherService->getCurrentConditionsForGarden(
                $garden,
                $area,
                forceRefresh: $request->boolean('refresh'),
            );
        } catch (WeatherProviderException $e) {
            return $this->weatherErrorResponse($e);
        } catch (Throwable) {
            return response()->json([
                'success' => false,
                'error_code' => 'weather_provider_error',
                'message' => 'Data prakiraan cuaca BMKG belum dapat dimuat saat ini.',
            ], 502);
        }

        return $this->successResponse($payload, 'Prakiraan cuaca BMKG berhasil dimuat');
    }

    /**
     * Return cached 3-day BMKG weather forecast for a garden via its Village's verified adm4 code.
     */
    public function forecast(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'garden_id' => ['required_without:monitoring_area_id', 'nullable', 'uuid', 'exists:gardens,id'],
            'monitoring_area_id' => ['nullable', 'uuid', 'exists:monitoring_areas,id'],
            'days' => ['nullable', 'integer', 'min:1', 'max:3'],
            'refresh' => ['sometimes', 'boolean'],
        ]);

        $area = ! empty($validated['monitoring_area_id'])
            ? MonitoringArea::with('garden')->find($validated['monitoring_area_id'])
            : null;
        $garden = $area?->garden ?? Garden::find($validated['garden_id']);

        if (! $garden) {
            return $this->errorResponse('Kebun tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $garden->id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke prakiraan cuaca kebun ini', 403);
        }

        try {
            $forecast = $this->weatherService->getForecastForGarden(
                $garden,
                $area,
                isset($validated['days']) ? (int) $validated['days'] : null,
                forceRefresh: $request->boolean('refresh'),
            );
        } catch (WeatherProviderException $e) {
            return $this->weatherErrorResponse($e);
        } catch (Throwable) {
            return response()->json([
                'success' => false,
                'error_code' => 'weather_provider_error',
                'message' => 'Prakiraan cuaca BMKG belum dapat dimuat saat ini.',
            ], 502);
        }

        return $this->successResponse($forecast, 'Prakiraan cuaca 3 hari BMKG berhasil dimuat');
    }

    /**
     * Trigger BMKG weather forecast refresh for a single garden or dispatch a background sync job.
     */
    public function fetch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'garden_id' => ['nullable', 'uuid', 'exists:gardens,id'],
            'monitoring_area_id' => ['nullable', 'uuid', 'exists:monitoring_areas,id'],
            'queue' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['queue']) || (empty($validated['garden_id']) && empty($validated['monitoring_area_id']))) {
            if (! empty($validated['garden_id']) && ! $this->territoryScope->canAccessGarden($request->user(), $validated['garden_id'])) {
                return $this->errorResponse('Anda tidak memiliki akses ke kebun ini', 403);
            }

            FetchGardenWeatherJob::dispatch(
                $validated['garden_id'] ?? null,
                $validated['monitoring_area_id'] ?? null,
            );

            return $this->successResponse(null, 'Job sinkronisasi cuaca BMKG telah dijadwalkan', 202);
        }

        $area = ! empty($validated['monitoring_area_id'])
            ? MonitoringArea::with('garden')->find($validated['monitoring_area_id'])
            : null;
        $garden = $area?->garden ?? Garden::find($validated['garden_id']);

        if (! $garden) {
            return $this->errorResponse('Kebun tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $garden->id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke kebun ini', 403);
        }

        try {
            $payload = $this->weatherService->getCurrentConditionsForGarden($garden, $area, forceRefresh: true);
        } catch (WeatherProviderException $e) {
            return $this->weatherErrorResponse($e);
        } catch (Throwable) {
            return response()->json([
                'success' => false,
                'error_code' => 'weather_provider_error',
                'message' => 'Gagal memperbarui prakiraan cuaca BMKG untuk kebun ini.',
            ], 502);
        }

        return $this->successResponse($payload, 'Prakiraan cuaca BMKG berhasil diperbarui', 201);
    }

    protected function weatherErrorResponse(WeatherProviderException $exception): JsonResponse
    {
        return response()->json([
            'success' => false,
            'error_code' => $exception->errorCode,
            'message' => $exception->getMessage(),
        ], $exception->httpStatus);
    }
}
