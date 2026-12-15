<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Account-first self-registration per PRD_SISTEM_DURIAN_FARM §4.1, PRD_KEBUN_DAN_WILAYAH §4.1,
     * and BUSINESS_RULES_PRODUCT_DRAFT §1:
     * Self-registration only creates `petani` accounts (`owner` accepted as backward-compatible alias).
     * Out-of-scope or privileged roles (`super_admin`, `admin`, `tenaga_kerja`, `pemerintah_desa`) are rejected.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        $hasGarden = $this->filled('garden.name');

        $rules = [
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'role' => ['nullable', 'string', Rule::in(['petani', 'owner'])],
            'device_name' => ['nullable', 'string', 'max:100'],
            'client_type' => ['nullable', 'string', 'in:web,mobile,api'],
            'owner_type' => ['nullable', 'string', Rule::in(['individual', 'organization', 'cooperative'])],
            'address' => ['nullable', 'string', 'max:500'],

            // Optional territory onboarding (only validated when caller explicitly sends garden data)
            'village_id' => ['nullable', 'uuid', 'exists:villages,id'],
            'village' => ['nullable', 'array'],
            'village.name' => ['nullable', 'string', 'max:150'],
            'village.district' => ['nullable', 'string', 'max:150'],
            'village.regency' => ['nullable', 'string', 'max:150'],
            'village.province' => ['nullable', 'string', 'max:150'],

            'block_id' => ['nullable', 'uuid', 'exists:blocks,id'],
            'block' => ['nullable', 'array'],
            'block.name' => ['nullable', 'string', 'max:100'],
            'block.area_hectares' => ['nullable', 'numeric', 'min:0', 'max:99999999.9999'],
            'block.description' => ['nullable', 'string', 'max:1000'],

            'garden' => ['nullable', 'array'],
            'garden.name' => ['nullable', 'string', 'max:150'],
            'garden.area_hectares' => ['nullable', 'numeric', 'min:0', 'max:99999999.9999'],
            'garden.ownership_type' => ['nullable', 'string', Rule::in(['individual', 'joint', 'cooperative', 'company'])],
            'garden.address' => ['nullable', 'string', 'max:500'],
            'garden.description' => ['nullable', 'string', 'max:1000'],
        ];

        if ($hasGarden) {
            $rules['village_id'] = ['nullable', 'uuid', 'exists:villages,id', 'required_without:village.name'];
            $rules['village.name'] = ['required_without:village_id', 'nullable', 'string', 'max:150'];
            $rules['block_id'] = ['nullable', 'uuid', 'exists:blocks,id', 'required_without:block.name'];
            $rules['block.name'] = ['required_without:block_id', 'nullable', 'string', 'max:100'];
        }

        return $rules;
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'Nama lengkap wajib diisi.',
            'email.required' => 'Alamat email wajib diisi.',
            'email.email' => 'Format alamat email tidak valid.',
            'email.unique' => 'Alamat email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.',
            'password.required' => 'Kata sandi wajib diisi.',
            'password.min' => 'Kata sandi minimal terdiri dari 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi tidak cocok.',
            'role.in' => 'Peran yang dipilih tidak diizinkan untuk registrasi mandiri.',
            'village_id.required_without' => 'Pilih desa yang ada atau isi nama desa baru.',
            'village.name.required_without' => 'Nama desa wajib diisi jika menambah desa baru.',
            'block_id.required_without' => 'Pilih blok yang ada atau isi nama blok baru.',
            'block.name.required_without' => 'Nama blok wajib diisi jika menambah blok baru.',
        ];
    }
}
