<?php

namespace App\Http\Resources\Api\V1;

use App\Services\BmkgWeatherProvider;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VillageResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $isSuperAdmin = (bool) $request->user()?->hasRole('super_admin');
        $hasCoords = method_exists($this->resource, 'hasValidCoordinates')
            ? $this->resource->hasValidCoordinates()
            : ($this->latitude !== null && $this->longitude !== null);
        $hasBmkgCode = BmkgWeatherProvider::isValidAdm4Code($this->reference_code);

        return [
            'id' => $this->id,
            'name' => $this->name,
            'village_code' => $this->village_code,
            'reference_code' => $this->reference_code,
            'has_bmkg_code' => $hasBmkgCode,
            'district' => $this->district,
            'regency' => $this->regency,
            'province' => $this->province,
            'has_weather_coordinates' => $hasCoords,
            'latitude' => $this->when($isSuperAdmin, fn () => $this->latitude !== null ? (float) $this->latitude : null),
            'longitude' => $this->when($isSuperAdmin, fn () => $this->longitude !== null ? (float) $this->longitude : null),
            'coordinate_source' => $this->when($isSuperAdmin, fn () => $this->coordinate_source),
            'blocks_count' => $this->when(isset($this->blocks_count), fn () => (int) $this->blocks_count),
            'gardens_count' => $this->when(isset($this->gardens_count), fn () => (int) $this->gardens_count),
            'trees_count' => $this->when(isset($this->trees_count), fn () => (int) $this->trees_count),
            'blocks' => BlockResource::collection($this->whenLoaded('blocks')),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
