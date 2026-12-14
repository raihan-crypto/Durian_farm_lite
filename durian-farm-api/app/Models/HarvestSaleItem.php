<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HarvestSaleItem extends Model
{
    use HasFactory, HasUuids;

    protected $table = 'harvest_sale_items';

    protected $primaryKey = 'id';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'sale_id',
        'harvest_record_id',
        'harvest_detail_id',
        'tree_id',
        'unit',
        'quantity_sold',
        'unit_price_idr',
        'line_total_idr',
    ];

    protected function casts(): array
    {
        return [
            'quantity_sold' => 'decimal:3',
            'unit_price_idr' => 'decimal:2',
            'line_total_idr' => 'decimal:2',
        ];
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(HarvestSale::class, 'sale_id');
    }

    public function harvestRecord(): BelongsTo
    {
        return $this->belongsTo(HarvestRecord::class, 'harvest_record_id');
    }

    public function harvestDetail(): BelongsTo
    {
        return $this->belongsTo(HarvestDetail::class, 'harvest_detail_id');
    }

    public function tree(): BelongsTo
    {
        return $this->belongsTo(Tree::class, 'tree_id');
    }
}
