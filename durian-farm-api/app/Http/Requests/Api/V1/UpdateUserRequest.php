<?php

namespace App\Http\Requests\Api\V1;

use App\Services\RoleHierarchyService;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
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
        $userId = $this->route('user') ?? $this->route('id');

        return [
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'email' => [
                'sometimes',
                'required',
                'string',
                'email',
                'max:150',
                Rule::unique('users', 'email')->ignore($userId),
            ],
            'password' => ['nullable', 'string', 'min:8'],
            'phone' => ['nullable', 'string', 'max:30'],
            'organization_id' => ['nullable', 'string', 'exists:organizations,id'],
            'is_active' => ['nullable', 'boolean'],
            'role_ids' => ['nullable', 'array'],
            'role_ids.*' => [
                'string',
                Rule::exists('roles', 'id')->whereIn('name', RoleHierarchyService::PRODUCT_ROLES),
            ],
            'role_names' => ['nullable', 'array'],
            'role_names.*' => ['string', Rule::in(RoleHierarchyService::PRODUCT_ROLES), 'exists:roles,name'],
        ];
    }
}
