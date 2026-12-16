<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class VillageRequest extends FormRequest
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
            'name' => ['required', 'string', 'max:150'],
            'reference_code' => ['nullable', 'string', 'max:30'],
            'district' => ['nullable', 'string', 'max:150'],
            'regency' => ['nullable', 'string', 'max:150'],
            'province' => ['nullable', 'string', 'max:150'],
            'latitude' => ['nullable', 'required_with:longitude', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'required_with:latitude', 'numeric', 'between:-180,180'],
            'coordinate_source' => ['nullable', 'string', 'max:100'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'latitude.required_with' => 'Latitude dan longitude harus diisi bersama.',
            'latitude.numeric' => 'Format latitude harus berupa angka desimal yang valid.',
            'latitude.between' => 'Latitude harus berada pada rentang -90 hingga 90.',
            'longitude.required_with' => 'Latitude dan longitude harus diisi bersama.',
            'longitude.numeric' => 'Format longitude harus berupa angka desimal yang valid.',
            'longitude.between' => 'Longitude harus berada pada rentang -180 hingga 180.',
            'coordinate_source.max' => 'Sumber/metode koordinat maksimal 100 karakter.',
        ];
    }
}
