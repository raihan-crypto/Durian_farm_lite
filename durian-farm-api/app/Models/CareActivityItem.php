<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CareActivityItem extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = ['care_activity_id', 'product_id', 'quantity', 'unit', 'notes'];

    protected function casts(): array
    {
        return ['quantity' => 'decimal:3'];
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(CareActivity::class, 'care_activity_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(AgriculturalProduct::class, 'product_id');
    }
}
