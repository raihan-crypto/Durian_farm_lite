<?php

namespace App\Models;

use App\Services\TreeIdentityNumberService;
use App\Traits\Auditable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Tree extends Model
{
    use Auditable, HasFactory, HasUuids, SoftDeletes;

    protected $table = 'trees';

    protected $primaryKey = 'id';

    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * Tree statuses with their Indonesian labels (SRS 4.4).
     *
     * @var array<string, string>
     */
    public const STATUS_LABELS = [
        'active' => 'Aktif',
        'inactive' => 'Tidak aktif',
        'unproductive' => 'Tidak produktif',
        'sick' => 'Sakit',
        'monitoring' => 'Dalam pemantauan',
        'dead' => 'Mati',
        'removed' => 'Ditebang',
    ];

    /**
     * Activity type used in activity_photos for tree photos.
     */
    public const PHOTO_ACTIVITY_TYPE = 'tree';

    protected $fillable = [
        'garden_id',
        'variety_id',
        'tree_code',
        'tree_identity_number',
        'tree_number',
        'garden_tree_sequence',
        'tree_name',
        'planted_at',
        'planting_age_months',
        'initial_diameter_cm',
        'initial_height_m',
        'initial_canopy_width_m',
        'latitude',
        'longitude',
        'status',
        'notes',
        'photo_path',
    ];

    protected $appends = [
        'qr_token',
    ];

    public function getQrTokenAttribute(): ?string
    {
        if (array_key_exists('qr_token', $this->attributes)) {
            return $this->attributes['qr_token'];
        }

        if ($this->relationLoaded('qrCode')) {
            return $this->qrCode?->is_active ? $this->qrCode->public_token : null;
        }

        return null;
    }

    protected static function booted(): void
    {
        static::saving(function (Tree $tree) {
            $service = app(TreeIdentityNumberService::class);
            $wasSystemCode = blank($tree->tree_code)
                || ($tree->exists && $tree->tree_code === $tree->getOriginal('tree_identity_number'));

            // Per-garden monotonic tree sequence for physical printed labels (TREE_PRINTED_LABEL_SPEC).
            // Re-allocated in destination garden when a tree is moved so codes stay unambiguous per garden
            // without reusing old numbers in the origin garden or changing trees.id / QR public_token.
            if (! empty($tree->garden_id) && (empty($tree->garden_tree_sequence) || ($tree->exists && $tree->isDirty('garden_id')))) {
                $tree->garden_tree_sequence = $service->nextGardenTreeSequence((string) $tree->garden_id);
            }

            // Auto generate or recalculate code if missing, tree_number missing, or garden/variety changed
            if (empty($tree->tree_number) || empty($tree->tree_identity_number) || $tree->isDirty(['garden_id', 'variety_id'])) {
                $generated = $service->generateForTree($tree);
                $tree->tree_identity_number = $generated;

                if ($wasSystemCode) {
                    $tree->tree_code = $generated;
                }
            }
        });
    }

    protected function casts(): array
    {
        return [
            'tree_number' => 'integer',
            'garden_tree_sequence' => 'integer',
            'planted_at' => 'date',
            'planting_age_months' => 'integer',
            'initial_diameter_cm' => 'decimal:2',
            'initial_height_m' => 'decimal:2',
            'initial_canopy_width_m' => 'decimal:2',
            'latitude' => 'decimal:7',
            'longitude' => 'decimal:7',
        ];
    }

    /**
     * Short physical label code ([KODE_KEBUN][NOMOR_URUT_POHON], e.g. A001).
     * Returns null if garden label code or per-garden sequence is missing.
     */
    public function printLabelCode(?string $gardenLabelCode = null): ?string
    {
        $prefix = $gardenLabelCode;
        if ($prefix === null) {
            if ($this->relationLoaded('garden')) {
                $prefix = $this->garden?->label_code;
            } elseif (! empty($this->garden_id)) {
                $prefix = Garden::withTrashed()->whereKey($this->garden_id)->value('label_code');
            }
        }

        return TreeIdentityNumberService::formatPrintLabelCode($prefix, $this->garden_tree_sequence);
    }

    public function garden(): BelongsTo
    {
        return $this->belongsTo(Garden::class, 'garden_id');
    }

    public function variety(): BelongsTo
    {
        return $this->belongsTo(DurianVariety::class, 'variety_id');
    }

    public function qrCode(): HasOne
    {
        return $this->hasOne(TreeQrCode::class, 'tree_id');
    }

    public function measurements(): HasMany
    {
        return $this->hasMany(TreeMeasurement::class, 'tree_id')->orderBy('measured_at', 'desc');
    }

    public function latestMeasurement(): HasOne
    {
        return $this->hasOne(TreeMeasurement::class, 'tree_id')->latestOfMany('measured_at');
    }

    public function fertilizationRecords(): HasMany
    {
        return $this->hasMany(FertilizationRecord::class, 'tree_id')->orderBy('activity_date', 'desc');
    }

    public function careActivities(): HasMany
    {
        return $this->hasMany(CareActivity::class, 'tree_id')->orderBy('activity_date', 'desc');
    }

    public function sprayingRecords(): HasMany
    {
        return $this->hasMany(SprayingRecord::class, 'tree_id')->orderBy('activity_date', 'desc');
    }

    public function floweringRecords(): HasMany
    {
        return $this->hasMany(FloweringRecord::class, 'tree_id')->orderBy('flowering_date', 'desc');
    }

    public function fruitDevelopmentRecords(): HasMany
    {
        return $this->hasMany(FruitDevelopmentRecord::class, 'tree_id')->orderBy('observation_date', 'desc');
    }

    public function harvestRecords(): HasMany
    {
        return $this->hasMany(HarvestRecord::class, 'tree_id')->orderBy('created_at', 'desc');
    }

    public function photos(): HasMany
    {
        return $this->hasMany(ActivityPhoto::class, 'activity_id')
            ->where('activity_type', self::PHOTO_ACTIVITY_TYPE)
            ->orderBy('created_at', 'desc');
    }

    /**
     * Get the human readable status label.
     */
    public function statusLabel(): string
    {
        return self::STATUS_LABELS[$this->status] ?? (string) $this->status;
    }

    /**
     * Get the tree age in months based on planting date or recorded planting age.
     */
    public function ageInMonths(): ?int
    {
        if ($this->planted_at !== null) {
            return (int) $this->planted_at->diffInMonths(now());
        }

        return $this->planting_age_months;
    }
}
