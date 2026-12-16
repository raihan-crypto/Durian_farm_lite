<?php

namespace App\Models;

use App\Services\TerritoryCodeService;
use App\Services\TerritoryDuplicateGuard;
use App\Services\TreeIdentityNumberService;
use App\Services\WeatherService;
use App\Traits\Auditable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\SoftDeletes;

class Garden extends Model
{
    use Auditable, HasFactory, HasUuids, SoftDeletes;

    protected $table = 'gardens';

    protected $primaryKey = 'id';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'block_id',
        'name',
        'ownership_type',
        'garden_code',
        'village_garden_number',
        'label_code',
        'area_m2',
        'area_hectares',
        'address',
        'latitude',
        'longitude',
        'description',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'village_garden_number' => 'integer',
            'area_m2' => 'decimal:2',
            'area_hectares' => 'decimal:4',
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Garden $garden) {
            $codeService = app(TerritoryCodeService::class);
            $identityService = app(TreeIdentityNumberService::class);

            if (blank($garden->label_code)) {
                $garden->label_code = $identityService->nextGardenLabelCode();
            } else {
                $garden->label_code = strtoupper(trim((string) $garden->label_code));
            }

            if ($garden->block_id === null) {
                $garden->garden_code = null;
                $garden->village_garden_number = null;
            } else {
                if ($garden->garden_code !== null && trim((string) $garden->garden_code) !== '') {
                    $garden->garden_code = $codeService->normalizeGardenCode($garden->garden_code);
                } else {
                    $garden->garden_code = $codeService->gardenCodeFor($garden);
                }

                $newVillageId = Block::withTrashed()->whereKey($garden->block_id)->value('village_id');
                $oldVillageId = $garden->getOriginal('block_id')
                    ? Block::withTrashed()->whereKey($garden->getOriginal('block_id'))->value('village_id')
                    : null;

                if ($newVillageId && (empty($garden->village_garden_number) || ($garden->isDirty('block_id') && $oldVillageId !== $newVillageId))) {
                    $garden->village_garden_number = $identityService
                        ->nextGardenNumberInVillage((string) $newVillageId);
                }
            }

            if ($garden->isDirty('area_m2')) {
                $garden->area_hectares = $garden->area_m2 !== null
                    ? round((float) $garden->area_m2 / 10000, 4)
                    : null;
            } elseif ($garden->isDirty('area_hectares')) {
                $garden->area_m2 = $garden->area_hectares !== null
                    ? round((float) $garden->area_hectares * 10000, 2)
                    : null;
            }

            app(TerritoryDuplicateGuard::class)->assertGardenIsUnique($garden);

            if (empty($garden->status)) {
                $garden->status = 'active';
            }
        });

        static::saved(function (Garden $garden) {
            if ($garden->wasChanged(['garden_code', 'village_garden_number', 'block_id'])) {
                app(TerritoryCodeService::class)->refreshTreesOfGarden($garden->id);
            }

            if ($garden->wasChanged('block_id')) {
                app(WeatherService::class)->invalidateGardenWeatherRecords($garden->id);
            }
        });
    }

    public function block(): BelongsTo
    {
        return $this->belongsTo(Block::class, 'block_id');
    }

    public function owners(): BelongsToMany
    {
        return $this->belongsToMany(Owner::class, 'garden_owners', 'garden_id', 'owner_id')
            ->using(GardenOwner::class)
            ->withPivot(['id', 'ownership_percentage', 'start_date', 'end_date'])
            ->withTimestamps();
    }

    public function gardenOwners(): HasMany
    {
        return $this->hasMany(GardenOwner::class, 'garden_id');
    }

    public function farmers(): BelongsToMany
    {
        return $this->belongsToMany(Farmer::class, 'garden_farmers', 'garden_id', 'farmer_id')
            ->using(GardenFarmer::class)
            ->withPivot(['id', 'assignment_date', 'end_date'])
            ->withTimestamps();
    }

    public function gardenFarmers(): HasMany
    {
        return $this->hasMany(GardenFarmer::class, 'garden_id');
    }

    public function trees(): HasMany
    {
        return $this->hasMany(Tree::class, 'garden_id');
    }

    public function monitoringAreas(): HasMany
    {
        return $this->hasMany(MonitoringArea::class, 'garden_id');
    }

    public function harvestSeasons(): HasMany
    {
        return $this->hasMany(HarvestSeason::class, 'garden_id');
    }

    public function harvestSessions(): HasMany
    {
        return $this->hasMany(HarvestSession::class, 'garden_id');
    }

    public function harvestRecords(): HasMany
    {
        return $this->hasMany(HarvestRecord::class, 'garden_id');
    }

    public function fertilizationRecords(): HasManyThrough
    {
        return $this->hasManyThrough(FertilizationRecord::class, Tree::class, 'garden_id', 'tree_id');
    }

    public function sprayingRecords(): HasManyThrough
    {
        return $this->hasManyThrough(SprayingRecord::class, Tree::class, 'garden_id', 'tree_id');
    }

    public function treeMeasurements(): HasManyThrough
    {
        return $this->hasManyThrough(TreeMeasurement::class, Tree::class, 'garden_id', 'tree_id');
    }

    public function weatherRecords(): HasMany
    {
        return $this->hasMany(WeatherRecord::class, 'garden_id');
    }
}
