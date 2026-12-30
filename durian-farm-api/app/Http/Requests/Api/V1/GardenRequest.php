<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class GardenRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $rawCode = $this->input('garden_code', $this->input('garden_number'));

        if ($rawCode !== null) {
            $trimmed = trim((string) $rawCode);
            $this->merge([
                'garden_code' => $trimmed === '' ? null : $trimmed,
            ]);
        }

        if ($this->has('label_code')) {
            $rawPrefix = strtoupper(trim((string) $this->input('label_code')));
            $this->merge([
                'label_code' => $rawPrefix === '' ? null : $rawPrefix,
            ]);
        }
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $isPost = $this->isMethod('post');

        $rules = [
            'block_id' => ['nullable', 'uuid', 'exists:blocks,id'],
            'village_id' => ['nullable', 'uuid', 'exists:villages,id'],
            'province' => ['nullable', 'string', 'max:150'],
            'regency' => ['nullable', 'string', 'max:150'],
            'district' => ['nullable', 'string', 'max:150'],
            'village_name' => ['nullable', 'string', 'max:150'],
            'name' => $isPost ? ['required', 'string', 'max:150'] : ['sometimes', 'required', 'string', 'max:150'],
            'garden_code' => ['nullable', 'regex:/^\d{1,3}$/', 'not_in:0,00,000'],
            'label_code' => ['nullable', 'string', 'max:3', 'regex:/^[A-Za-z]{1,3}$/'],
            'area_m2' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'area_hectares' => ['nullable', 'numeric', 'min:0', 'max:99999999.9999'],
            'address' => ['nullable', 'string'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'description' => ['nullable', 'string'],
        ];

        if ($this->isMethod('post')) {
            $rules['owners'] = ['nullable', 'array'];
            $rules['owners.*.owner_id'] = ['required', 'uuid', 'exists:owners,id'];
            $rules['owners.*.ownership_percentage'] = ['nullable', 'numeric', 'min:0.01', 'max:100'];
            $rules['owners.*.start_date'] = ['nullable', 'date'];
            $rules['owners.*.end_date'] = ['nullable', 'date', 'after_or_equal:owners.*.start_date'];

            $rules['farmers'] = ['nullable', 'array'];
            $rules['farmers.*.farmer_id'] = ['required', 'uuid', 'exists:farmers,id'];
            $rules['farmers.*.assignment_date'] = ['nullable', 'date'];
            $rules['farmers.*.end_date'] = ['nullable', 'date', 'after_or_equal:farmers.*.assignment_date'];
        }

        return $rules;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama kebun wajib diisi.',
            'garden_code.regex' => 'Nomor kebun harus berupa angka 1 sampai 999 (maksimal 3 digit).',
            'garden_code.not_in' => 'Nomor kebun minimal 1 (misalnya 27 atau 027).',
            'label_code.regex' => 'Awalan label kebun harus berupa 1 sampai 3 huruf (contoh: V, VV, atau VVV).',
            'label_code.max' => 'Awalan label kebun maksimal 3 huruf.',
            'area_m2.numeric' => 'Luas kebun (m²) harus berupa angka.',
            'area_m2.min' => 'Luas kebun (m²) tidak boleh bernilai negatif.',
        ];
    }
}
