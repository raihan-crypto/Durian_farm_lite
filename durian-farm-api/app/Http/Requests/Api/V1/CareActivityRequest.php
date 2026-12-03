<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CareActivityRequest extends FormRequest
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
            'activity_type' => ['required', Rule::in(['watering', 'fertilization', 'pruning'])],
            'target_type' => ['required', Rule::in(['tree', 'garden'])],
            'garden_id' => ['required', 'uuid', 'exists:gardens,id'],
            'tree_id' => ['nullable', 'required_if:target_type,tree', 'prohibited_if:target_type,garden', 'uuid', 'exists:trees,id'],
            'activity_date' => ['required', 'date', 'before_or_equal:now'],
            'method' => ['nullable', 'string', 'max:100'],
            'amount' => ['nullable', 'numeric', 'gt:0', 'max:999999999.999'],
            'unit' => ['nullable', 'string', 'max:30'],
            'notes' => ['nullable', 'string', 'max:5000'],
            'dosage_notes' => ['nullable', 'string', 'max:5000'],
            'items' => ['required_if:activity_type,fertilization', 'array', 'min:1'],
            'items.*.product_id' => ['required_with:items', 'uuid', 'exists:agricultural_products,id'],
            'items.*.quantity' => ['required_with:items', 'numeric', 'gt:0', 'max:999999999.999'],
            'items.*.unit' => ['nullable', 'string', 'max:30'],
            'items.*.notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
