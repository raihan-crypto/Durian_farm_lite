<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GardenResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $areaM2 = $this->area_m2 !== null
            ? round((float) $this->area_m2, 2)
            : ($this->area_hectares !== null ? round((float) $this->area_hectares * 10000, 2) : null);

        $areaHectares = $this->area_hectares !== null
            ? (float) $this->area_hectares
            : ($areaM2 !== null ? round($areaM2 / 10000, 4) : null);

        return [
            'id' => $this->id,
            'block_id' => $this->block_id,
            'name' => $this->name,
            'garden_code' => $this->garden_code,
            'label_code' => $this->label_code,
            'status' => $this->status ?? 'active',
            'is_location_complete' => $this->block_id !== null && $areaM2 !== null && $areaM2 > 0,
            'area_m2' => $areaM2,
            'area_hectares' => $areaHectares,
            'address' => $this->address,
            'latitude' => $this->latitude !== null ? (float) $this->latitude : null,
            'longitude' => $this->longitude !== null ? (float) $this->longitude : null,
            'description' => $this->description,
            'block' => $this->whenLoaded('block', fn () => $this->block ? new BlockResource($this->block) : null),
            'trees_count' => $this->when(isset($this->trees_count), fn () => (int) $this->trees_count),
            'active_trees_count' => $this->when(isset($this->active_trees_count), fn () => (int) $this->active_trees_count),
            'inactive_trees_count' => $this->when(isset($this->inactive_trees_count), fn () => (int) $this->inactive_trees_count),
            'harvest_seasons_count' => $this->when(isset($this->harvest_seasons_count), fn () => (int) $this->harvest_seasons_count),
            'harvest_sessions_count' => $this->when(isset($this->harvest_sessions_count), fn () => (int) $this->harvest_sessions_count),
            'owners' => GardenOwnerResource::collection($this->whenLoaded('gardenOwners')),
            'farmer_assignments' => GardenFarmerResource::collection($this->whenLoaded('gardenFarmers')),
            'trees' => $this->whenLoaded('trees', function () {
                return $this->trees->map(fn ($tree) => [
                    'id' => $tree->id,
                    'tree_code' => $tree->tree_code,
                    'tree_identity_number' => $tree->tree_identity_number,
                    'garden_tree_sequence' => $tree->garden_tree_sequence,
                    'print_label_code' => method_exists($tree, 'printLabelCode')
                        ? $tree->printLabelCode($this->label_code)
                        : null,
                    'tree_name' => $tree->tree_name,
                    'status' => $tree->status,
                    'status_label' => method_exists($tree, 'statusLabel') ? $tree->statusLabel() : $tree->status,
                    'planted_at' => $tree->planted_at?->toDateString(),
                    'planting_age_months' => $tree->planting_age_months,
                    'age_months' => method_exists($tree, 'ageInMonths') ? $tree->ageInMonths() : null,
                    'variety' => $tree->variety ? [
                        'id' => $tree->variety->id,
                        'name' => $tree->variety->name,
                    ] : null,
                ])->values();
            }),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
