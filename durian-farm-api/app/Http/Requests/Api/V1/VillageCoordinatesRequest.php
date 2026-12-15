<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class VillageCoordinatesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'coordinate_source' => ['nullable', 'string', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'latitude.required' => 'Latitude dan longitude harus diisi bersama.',
            'latitude.numeric' => 'Format latitude harus berupa angka desimal yang valid.',
            'latitude.between' => 'Latitude harus berada pada rentang -90 hingga 90.',
            'longitude.required' => 'Latitude dan longitude harus diisi bersama.',
            'longitude.numeric' => 'Format longitude harus berupa angka desimal yang valid.',
            'longitude.between' => 'Longitude harus berada pada rentang -180 hingga 180.',
            'coordinate_source.max' => 'Sumber/metode koordinat maksimal 100 karakter.',
        ];
    }
}
