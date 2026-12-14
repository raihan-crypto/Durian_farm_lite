<?php

namespace App\Models;

use App\Traits\Auditable;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class HarvestSale extends Model
{
    use Auditable, HasFactory, HasUuids, SoftDeletes;

    protected $table = 'harvest_sales';

    protected $primaryKey = 'id';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'garden_id',
        'sale_date',
        'status',
        'reference_no',
        'buyer_name',
        'notes',
        'total_gross_idr',
        'recorded_by',
        'confirmed_at',
        'voided_at',
    ];

    protected function casts(): array
    {
        return [
            'sale_date' => 'date',
            'total_gross_idr' => 'decimal:2',
            'confirmed_at' => 'datetime',
            'voided_at' => 'datetime',
        ];
    }

    public function garden(): BelongsTo
    {
        return $this->belongsTo(Garden::class, 'garden_id');
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(HarvestSaleItem::class, 'sale_id');
    }
}
