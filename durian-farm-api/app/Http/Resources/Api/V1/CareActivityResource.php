<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CareActivityResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'activity_type' => $this->activity_type,
            'target_type' => $this->tree_id ? 'tree' : 'garden',
            'garden_id' => $this->garden_id,
            'tree_id' => $this->tree_id,
            'activity_date' => $this->activity_date?->toISOString(),
            'method' => $this->method,
            'amount' => $this->amount !== null ? (float) $this->amount : null,
            'unit' => $this->unit,
            'dosage_notes' => $this->dosage_notes,
            'notes' => $this->notes,
            'garden' => $this->whenLoaded('garden', fn () => $this->garden ? [
                'id' => $this->garden->id,
                'name' => $this->garden->name,
            ] : null),
            'tree' => $this->whenLoaded('tree', fn () => $this->tree ? [
                'id' => $this->tree->id,
                'tree_code' => $this->tree->tree_identity_number ?: $this->tree->tree_code,
                'tree_name' => $this->tree->tree_name,
            ] : null),
            'recorder' => $this->whenLoaded('recorder', fn () => $this->recorder ? [
                'id' => $this->recorder->id,
                'name' => $this->recorder->name,
            ] : null),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'product_name' => $item->product?->name,
                'quantity' => (float) $item->quantity,
                'unit' => $item->unit,
                'notes' => $item->notes,
            ])->values()),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
