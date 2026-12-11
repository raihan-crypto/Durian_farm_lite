<?php

namespace App\Console\Commands;

use App\Services\TerritoryCatalogService;
use Illuminate\Console\Command;

class ImportTerritoryCatalogCommand extends Command
{
    protected $signature = 'durian:import-territory-catalog
        {file : Path ke file JSON array [{level, code, parent_code, name}]}
        {--source= : Sumber resmi dataset (wajib diisi)}
        {--dataset-version= : Versi/tanggal rilis dataset (wajib diisi)}
        {--effective-date= : Tanggal efektif YYYY-MM-DD (opsional)}
        {--deactivate-version= : Nonaktifkan baris lama dengan version ini yang tidak ter-update oleh impor baru}
        {--dry-run : Validasi struktur dataset tanpa menulis ke database}';

    protected $description = 'Impor atau perbarui katalog referensi wilayah nasional secara idempoten tanpa membuat Desa/Blok operasional';

    private const ALLOWED_LEVELS = ['province', 'regency', 'district', 'village'];

    public function handle(TerritoryCatalogService $catalogService): int
    {
        $path = (string) $this->argument('file');
        $source = trim((string) $this->option('source'));
        $version = trim((string) $this->option('dataset-version'));
        $effectiveDate = $this->option('effective-date') ? trim((string) $this->option('effective-date')) : null;
        $deactivateVersion = $this->option('deactivate-version') ? trim((string) $this->option('deactivate-version')) : null;
        $dryRun = (bool) $this->option('dry-run');

        if ($source === '' || $version === '') {
            $this->error('Opsi --source dan --dataset-version wajib diisi untuk keterlacakan dataset resmi.');

            return self::FAILURE;
        }

        if (! is_file($path)) {
            $this->error("File tidak ditemukan: {$path}");

            return self::FAILURE;
        }

        $decoded = json_decode((string) file_get_contents($path), true);
        if (! is_array($decoded)) {
            $this->error('Format file harus berupa JSON array yang valid.');

            return self::FAILURE;
        }

        foreach ($decoded as $index => $row) {
            if (! is_array($row)) {
                $this->error("Baris #{$index} bukan objek/array yang valid.");

                return self::FAILURE;
            }
            $level = (string) ($row['level'] ?? '');
            $code = trim((string) ($row['code'] ?? ''));
            $name = trim((string) ($row['name'] ?? ''));
            $parentCode = isset($row['parent_code']) ? trim((string) $row['parent_code']) : '';

            if (! in_array($level, self::ALLOWED_LEVELS, true) || $code === '' || $name === '') {
                $this->error("Baris #{$index} tidak valid (wajib memiliki level, code, dan name).");

                return self::FAILURE;
            }
            if ($level !== 'province' && $parentCode === '') {
                $this->error("Baris #{$index} ({$level} {$code}) wajib memiliki parent_code.");

                return self::FAILURE;
            }
        }

        if ($dryRun) {
            $this->info(sprintf('Dry-run valid: %d baris siap diimpor (%s / %s).', count($decoded), $source, $version));

            return self::SUCCESS;
        }

        $result = $catalogService->importRows($decoded, $source, $version, $effectiveDate);

        if ($deactivateVersion !== null && $deactivateVersion !== '' && $deactivateVersion !== $version) {
            \App\Models\TerritoryReference::query()
                ->where('version', $deactivateVersion)
                ->where('is_active', true)
                ->update(['is_active' => false, 'updated_at' => now()]);
        }

        $this->info(sprintf(
            'Katalog wilayah diperbarui (%s / %s): +%d baru, %d diperbarui. Tidak ada Desa/Blok operasional yang dibuat.',
            $source,
            $version,
            $result['inserted'],
            $result['updated']
        ));

        return self::SUCCESS;
    }
}
