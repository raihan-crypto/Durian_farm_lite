<?php

namespace App\Services;

use App\Models\TerritoryReference;
use App\Support\BanyumasRegionData;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TerritoryCatalogService
{
    /**
     * Seed baseline verified Banyumas data into territory_references if table is empty.
     * Never creates operational villages or blocks.
     */
    public function ensureBaselineSeeded(): void
    {
        if (TerritoryReference::query()->exists()) {
            return;
        }

        $rows = [
            ['level' => 'province', 'code' => '33', 'parent_code' => null, 'name' => BanyumasRegionData::PROVINCE],
            ['level' => 'regency', 'code' => '33.02', 'parent_code' => '33', 'name' => BanyumasRegionData::REGENCY],
        ];

        foreach (BanyumasRegionData::DISTRICTS as $districtName => $villages) {
            $districtShort = BanyumasRegionData::DISTRICT_CODES[$districtName] ?? BanyumasRegionData::UNKNOWN_DISTRICT_CODE;
            $districtCode = "33.02.{$districtShort}";
            $rows[] = [
                'level' => 'district',
                'code' => $districtCode,
                'parent_code' => '33.02',
                'name' => $districtName,
            ];

            foreach ($villages as $v) {
                $rows[] = [
                    'level' => 'village',
                    'code' => "{$districtCode}.{$v['code']}",
                    'parent_code' => $districtCode,
                    'name' => $v['name'],
                ];
            }
        }

        $this->importRows(
            $rows,
            'Kemendagri Kode & Data Wilayah Administrasi Pemerintahan (33.02 Kabupaten Banyumas baseline)',
            '33.02-banyumas-v1',
            '2025-01-01'
        );
    }

    /**
     * Idempotent upsert of territory reference rows by (level, code).
     * Preserves existing UUIDs and never creates operational villages/blocks.
     *
     * @param  array<int, array{level: string, code: string, parent_code?: string|null, name: string, is_active?: bool}>  $rows
     * @return array{inserted: int, updated: int}
     */
    public function importRows(array $rows, string $source, string $version, ?string $effectiveDate = null): array
    {
        $inserted = 0;
        $updated = 0;
        $now = now();

        DB::transaction(function () use ($rows, $source, $version, $effectiveDate, $now, &$inserted, &$updated): void {
            foreach (array_chunk($rows, 500) as $chunk) {
                $existingMap = TerritoryReference::query()
                    ->whereIn('code', array_column($chunk, 'code'))
                    ->get(['id', 'level', 'code'])
                    ->keyBy(fn (TerritoryReference $r) => "{$r->level}|{$r->code}");

                foreach ($chunk as $row) {
                    $key = "{$row['level']}|{$row['code']}";
                    $payload = [
                        'parent_code' => $row['parent_code'] ?? null,
                        'name' => trim((string) $row['name']),
                        'source' => $source,
                        'version' => $version,
                        'effective_date' => $effectiveDate,
                        'is_active' => $row['is_active'] ?? true,
                        'updated_at' => $now,
                    ];

                    if (isset($existingMap[$key])) {
                        TerritoryReference::query()
                            ->whereKey($existingMap[$key]->id)
                            ->update($payload);
                        $updated++;
                    } else {
                        TerritoryReference::query()->insert(array_merge($payload, [
                            'id' => (string) Str::uuid(),
                            'level' => $row['level'],
                            'code' => $row['code'],
                            'created_at' => $now,
                        ]));
                        $inserted++;
                    }
                }
            }
        });

        return ['inserted' => $inserted, 'updated' => $updated];
    }

    /**
     * Paginated, searchable query for a single hierarchy level scoped by parent_code.
     */
    public function queryLevel(
        string $level,
        ?string $parentCode = null,
        ?string $search = null,
        int $perPage = 50,
        bool $searchCode = true
    ): LengthAwarePaginator {
        $this->ensureBaselineSeeded();

        $query = TerritoryReference::query()
            ->where('level', $level)
            ->where('is_active', true);

        if ($parentCode !== null && trim($parentCode) !== '') {
            $query->where('parent_code', trim($parentCode));
        }

        if ($search !== null && trim($search) !== '') {
            $term = trim($search);
            $query->where(function ($q) use ($term, $searchCode) {
                $q->where('name', 'like', "%{$term}%");
                if ($searchCode) {
                    $q->orWhere('code', 'like', "%{$term}%");
                }
            });
        }

        return $query->orderBy('name')->paginate(min(max($perPage, 1), 100));
    }

    /**
     * Resolve readable parent administrative paths ("Kecamatan X · Kabupaten Y · Provinsi Z")
     * for a page of TerritoryReference items in a single batch query.
     *
     * @param  iterable<int, TerritoryReference>  $items
     * @return array<string, string>
     */
    public function administrativePaths(iterable $items): array
    {
        $codes = [];
        foreach ($items as $item) {
            if (! $item->parent_code) {
                continue;
            }
            $parts = explode('.', (string) $item->parent_code);
            // Collect parent code and all ancestor prefixes (e.g., 33.02.03 -> 33.02.03, 33.02, 33)
            for ($i = count($parts); $i >= 1; $i--) {
                $codes[implode('.', array_slice($parts, 0, $i))] = true;
            }
        }

        if ($codes === []) {
            return [];
        }

        $lookup = TerritoryReference::query()
            ->whereIn('code', array_keys($codes))
            ->where('is_active', true)
            ->get(['code', 'level', 'name'])
            ->keyBy('code');

        $paths = [];
        foreach ($items as $item) {
            if (! $item->parent_code) {
                $paths[$item->id] = '—';
                continue;
            }
            $parts = explode('.', (string) $item->parent_code);
            $segments = [];
            for ($i = count($parts); $i >= 1; $i--) {
                $ancestorCode = implode('.', array_slice($parts, 0, $i));
                $ancestor = $lookup->get($ancestorCode);
                if (! $ancestor) {
                    continue;
                }
                $prefix = match ($ancestor->level) {
                    'district' => 'Kecamatan ',
                    'regency' => '',
                    'province' => 'Provinsi ',
                    default => '',
                };
                $segments[] = $prefix.$ancestor->name;
            }
            $paths[$item->id] = $segments !== [] ? implode(' · ', $segments) : '—';
        }

        return $paths;
    }
}
