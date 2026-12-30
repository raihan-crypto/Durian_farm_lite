<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\TreeQrCodeRequest;
use App\Http\Resources\Api\V1\TreeQrCodeResource;
use App\Models\AuditLog;
use App\Models\Tree;
use App\Services\TerritoryScopeService;
use App\Services\TreeQrCodeService;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class TreeQrCodeController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected TerritoryScopeService $territoryScope,
        protected TreeQrCodeService $qrCodeService,
    ) {}

    /**
     * Get (or initialize) the QR Code metadata for a tree.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $tree = Tree::with('garden')->find($id);

        if (! $tree) {
            return $this->errorResponse('Pohon tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $tree->garden_id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke QR Code pohon ini', 403);
        }

        $qrCode = $this->qrCodeService->ensureForTree($tree);
        $qrCode->setRelation('tree', $tree);

        return $this->successResponse(
            new TreeQrCodeResource($qrCode),
            'QR Code pohon berhasil dimuat'
        );
    }

    /**
     * Update QR Code active status or allowed public information fields (SRS 10.1 & 10.3).
     */
    public function update(TreeQrCodeRequest $request, string $id): JsonResponse
    {
        $tree = Tree::with('garden')->find($id);

        if (! $tree) {
            return $this->errorResponse('Pohon tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $tree->garden_id)) {
            return $this->errorResponse('Anda tidak memiliki akses untuk mengubah QR Code pohon ini', 403);
        }

        $qrCode = $this->qrCodeService->ensureForTree($tree);
        $oldValues = [
            'is_active' => (bool) $qrCode->is_active,
            'public_fields' => $qrCode->public_fields,
        ];
        $qrCode->update($request->validated());
        $qrCode->refresh();
        $qrCode->setRelation('tree', $tree);

        AuditLog::create([
            'user_id' => $request->user()?->id,
            'action' => 'qr_updated',
            'table_name' => 'tree_qr_codes',
            'record_id' => $qrCode->id,
            'old_values' => $oldValues,
            'new_values' => [
                'is_active' => (bool) $qrCode->is_active,
                'public_fields' => $qrCode->public_fields,
            ],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return $this->successResponse(
            new TreeQrCodeResource($qrCode),
            'Pengaturan QR Code pohon berhasil diperbarui'
        );
    }

    /**
     * Regenerate the tree QR Code with a fresh token (invalidates the previous token).
     */
    public function regenerate(Request $request, string $id): JsonResponse
    {
        $tree = Tree::with('garden')->find($id);

        if (! $tree) {
            return $this->errorResponse('Pohon tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $tree->garden_id)) {
            return $this->errorResponse('Anda tidak memiliki akses untuk meregenerasi QR Code pohon ini', 403);
        }

        $qrCode = $this->qrCodeService->ensureForTree($tree);
        $previousGeneratedAt = $qrCode->generated_at?->toISOString();
        $qrCode = $this->qrCodeService->regenerate($qrCode);
        $qrCode->setRelation('tree', $tree);

        AuditLog::create([
            'user_id' => $request->user()?->id,
            'action' => 'qr_regenerated',
            'table_name' => 'tree_qr_codes',
            'record_id' => $qrCode->id,
            'old_values' => ['generated_at' => $previousGeneratedAt],
            'new_values' => [
                'tree_id' => $tree->id,
                'is_active' => (bool) $qrCode->is_active,
                'generated_at' => $qrCode->generated_at?->toISOString(),
            ],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return $this->successResponse(
            new TreeQrCodeResource($qrCode),
            'QR Code pohon berhasil diregenerasi'
        );
    }

    /**
     * Stream the rendered QR Code image (SVG or PNG) for printing or display.
     */
    public function image(Request $request, string $id): Response|JsonResponse
    {
        $tree = Tree::find($id);

        if (! $tree) {
            return $this->errorResponse('Pohon tidak ditemukan', 404);
        }

        if (! $this->territoryScope->canAccessGarden($request->user(), $tree->garden_id)) {
            return $this->errorResponse('Anda tidak memiliki akses ke QR Code pohon ini', 403);
        }

        $format = strtolower($request->string('format', 'svg')->toString());
        if (! in_array($format, ['svg', 'png'], true)) {
            return $this->errorResponse('Format gambar QR Code harus svg atau png', 422);
        }

        $size = min(max((int) $request->input('size', 300), 100), 1000);
        $qrCode = $this->qrCodeService->ensureForTree($tree);
        $rendered = $this->qrCodeService->renderCached($qrCode, $format, $size);
        $etag = '"qr-v5-'.md5($qrCode->public_token.':'.$format.':'.$size).'"';

        if ($request->header('If-None-Match') === $etag && ! $request->boolean('download')) {
            return response('', 304, [
                'ETag' => $etag,
                'Cache-Control' => 'private, max-age=3600',
            ]);
        }

        $headers = [
            'Content-Type' => $rendered['mime_type'],
            'Cache-Control' => 'private, max-age=3600',
            'ETag' => $etag,
        ];

        if ($request->boolean('download')) {
            $tree->loadMissing('garden');
            $safeCode = preg_replace('/[^A-Za-z0-9_-]/', '_', (string) ($tree->printLabelCode() ?: $tree->tree_identity_number ?: $tree->tree_code ?: $tree->id));
            $headers['Content-Disposition'] = "attachment; filename=\"qr-{$safeCode}.{$format}\"";
        }

        return response($rendered['content'], 200, $headers);
    }

    /**
     * Batch ensure or regenerate QR Codes for scoped trees with per-item result reporting
     * (PRD_SISTEM_DURIAN_FARM §4.10, BUSINESS_RULES_PRODUCT_DRAFT §5, PRODUCT_DESIGN_SPEC §6).
     */
    public function batchGenerate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'mode' => ['nullable', 'string', 'in:ensure,regenerate,activate,deactivate'],
            'village_id' => ['nullable', 'uuid', 'exists:villages,id'],
            'block_id' => ['nullable', 'uuid', 'exists:blocks,id'],
            'garden_id' => ['nullable', 'uuid', 'exists:gardens,id'],
            'tree_ids' => ['nullable', 'array', 'max:200'],
            'tree_ids.*' => ['uuid'],
            'include_svg' => ['nullable', 'boolean'],
            'size' => ['nullable', 'integer', 'min:120', 'max:600'],
        ]);

        $user = $request->user();
        $mode = $validated['mode'] ?? 'ensure';
        $isScopedGardenPrint = $mode === 'ensure' && ! empty($validated['garden_id']);

        if (! $user) {
            return $this->errorResponse('Tidak terautentikasi', 401);
        }

        if (! $user->hasRole('super_admin')) {
            if (! $isScopedGardenPrint || ! $this->territoryScope->canAccessGarden($user, $validated['garden_id'])) {
                return $this->errorResponse('Operasi QR Code massal hanya dapat dijalankan oleh Super Admin', 403);
            }
        }

        $query = Tree::query()->with(['garden.block.village', 'variety', 'qrCode']);

        $accessibleGardenIds = $this->territoryScope->getAccessibleGardenIds($user);
        if ($accessibleGardenIds !== null) {
            if (empty($accessibleGardenIds)) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('trees.garden_id', $accessibleGardenIds);
            }
        }

        if (! empty($validated['garden_id'])) {
            $query->where('trees.garden_id', $validated['garden_id']);
        }
        if (! empty($validated['block_id'])) {
            $blockId = $validated['block_id'];
            $query->whereHas('garden', fn (Builder $q) => $q->where('block_id', $blockId));
        }
        if (! empty($validated['village_id'])) {
            $villageId = $validated['village_id'];
            $query->whereHas('garden.block', fn (Builder $q) => $q->where('village_id', $villageId));
        }
        if (! empty($validated['tree_ids'])) {
            $query->whereIn('trees.id', $validated['tree_ids']);
        }

        $trees = $query
            ->orderBy('trees.garden_id')
            ->orderBy('trees.garden_tree_sequence')
            ->orderBy('trees.tree_code')
            ->limit(200)
            ->get();
        $includeSvg = (bool) ($validated['include_svg'] ?? false);
        $size = (int) ($validated['size'] ?? 240);

        $createdCount = 0;
        $regeneratedCount = 0;
        $updatedCount = 0;
        $unchangedCount = 0;
        $failedCount = 0;
        $items = [];

        foreach ($trees as $tree) {
            try {
                $existing = $tree->qrCode;
                if ($mode === 'activate') {
                    if (! $existing) {
                        $qrCode = $this->qrCodeService->ensureForTree($tree);
                        $status = 'created';
                        $statusLabel = 'Baru dibuat & diaktifkan';
                        $createdCount++;
                    } elseif (! $existing->is_active) {
                        $existing->update(['is_active' => true]);
                        $qrCode = $existing->refresh();
                        $status = 'activated';
                        $statusLabel = 'Diaktifkan';
                        $updatedCount++;
                    } else {
                        $qrCode = $existing;
                        $status = 'existing';
                        $statusLabel = 'Sudah aktif';
                        $unchangedCount++;
                    }
                } elseif ($mode === 'deactivate') {
                    if (! $existing) {
                        $qrCode = $this->qrCodeService->ensureForTree($tree);
                        $qrCode->update(['is_active' => false]);
                        $qrCode->refresh();
                        $status = 'deactivated';
                        $statusLabel = 'Dinonaktifkan';
                        $updatedCount++;
                    } elseif ($existing->is_active) {
                        $existing->update(['is_active' => false]);
                        $qrCode = $existing->refresh();
                        $status = 'deactivated';
                        $statusLabel = 'Dinonaktifkan';
                        $updatedCount++;
                    } else {
                        $qrCode = $existing;
                        $status = 'existing';
                        $statusLabel = 'Sudah nonaktif';
                        $unchangedCount++;
                    }
                } elseif ($existing && $mode === 'regenerate') {
                    $qrCode = $this->qrCodeService->regenerate($existing);
                    $status = 'regenerated';
                    $statusLabel = 'Diregenerasi';
                    $regeneratedCount++;
                } elseif ($existing) {
                    $qrCode = $existing;
                    $status = 'existing';
                    $statusLabel = 'Sudah tersedia';
                    $unchangedCount++;
                } else {
                    $qrCode = $this->qrCodeService->ensureForTree($tree);
                    $status = 'created';
                    $statusLabel = 'Baru dibuat';
                    $createdCount++;
                }

                $svgMarkup = null;
                if ($includeSvg) {
                    $svgMarkup = $this->qrCodeService->renderCached($qrCode, 'svg', $size)['content'];
                }

                $items[] = [
                    'tree_id' => $tree->id,
                    'tree_code' => $tree->tree_code,
                    'tree_identity_number' => $tree->tree_identity_number,
                    'garden_label_code' => $tree->garden?->label_code,
                    'garden_tree_sequence' => $tree->garden_tree_sequence,
                    'print_label_code' => $tree->printLabelCode(),
                    'tree_name' => $tree->tree_name,
                    'variety_name' => $tree->variety?->name,
                    'garden_name' => $tree->garden?->name,
                    'block_name' => $tree->garden?->block?->name,
                    'village_name' => $tree->garden?->block?->village?->name,
                    'is_active' => (bool) $qrCode->is_active,
                    'public_url' => $qrCode->qr_code,
                    'status' => $status,
                    'status_label' => $statusLabel,
                    'svg' => $svgMarkup,
                ];
            } catch (\Throwable $e) {
                $failedCount++;
                $items[] = [
                    'tree_id' => $tree->id,
                    'tree_code' => $tree->tree_code,
                    'tree_identity_number' => $tree->tree_identity_number,
                    'garden_label_code' => $tree->garden?->label_code,
                    'garden_tree_sequence' => $tree->garden_tree_sequence,
                    'print_label_code' => $tree->printLabelCode(),
                    'tree_name' => $tree->tree_name,
                    'variety_name' => $tree->variety?->name,
                    'garden_name' => $tree->garden?->name,
                    'block_name' => $tree->garden?->block?->name,
                    'village_name' => $tree->garden?->block?->village?->name,
                    'is_active' => false,
                    'public_url' => null,
                    'status' => 'failed',
                    'status_label' => 'Gagal diproses',
                    'error' => 'Gagal memproses QR untuk pohon ini',
                    'svg' => null,
                ];
            }
        }

        if ($createdCount > 0 || $regeneratedCount > 0 || $updatedCount > 0) {
            $auditAction = match ($mode) {
                'regenerate' => 'qr_batch_regenerated',
                'activate' => 'qr_batch_activated',
                'deactivate' => 'qr_batch_deactivated',
                default => 'qr_batch_ensured',
            };
            AuditLog::create([
                'user_id' => $user?->id,
                'action' => $auditAction,
                'table_name' => 'tree_qr_codes',
                'record_id' => 'batch',
                'old_values' => null,
                'new_values' => [
                    'mode' => $mode,
                    'total_processed' => count($items),
                    'created' => $createdCount,
                    'regenerated' => $regeneratedCount,
                    'updated' => $updatedCount,
                    'existing' => $unchangedCount,
                    'failed' => $failedCount,
                ],
                'ip_address' => $request->ip(),
                'user_agent' => $request->userAgent(),
            ]);
        }

        return $this->successResponse([
            'mode' => $mode,
            'summary' => [
                'total' => count($items),
                'created' => $createdCount,
                'regenerated' => $regeneratedCount,
                'updated' => $updatedCount,
                'existing' => $unchangedCount,
                'failed' => $failedCount,
            ],
            'items' => $items,
        ], 'Operasi QR Code massal selesai diproses');
    }

    /**
     * Return available and default public field options for QR Code configuration.
     */
    public function publicFieldsMeta(): JsonResponse
    {
        return $this->successResponse([
            'available_fields' => (array) config('durian.public_tree.available_fields', []),
            'default_fields' => (array) config('durian.public_tree.default_fields', []),
        ], 'Konfigurasi informasi publik pohon berhasil dimuat');
    }
}
