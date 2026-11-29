<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\PermissionResource;
use App\Http\Resources\Api\V1\RoleResource;
use App\Models\Permission;
use App\Models\Role;
use App\Services\RoleHierarchyService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

class RbacController extends Controller
{
    use ApiResponse;

    /**
     * Get active product roles (`super_admin` and `petani`) with their permissions.
     */
    public function roles(): JsonResponse
    {
        $roles = Role::with('permissions')
            ->whereIn('name', RoleHierarchyService::PRODUCT_ROLES)
            ->orderByRaw("CASE WHEN name = 'super_admin' THEN 0 ELSE 1 END")
            ->get();

        return $this->successResponse(
            RoleResource::collection($roles),
            'Daftar role berhasil dimuat'
        );
    }

    /**
     * Get all available permissions.
     */
    public function permissions(): JsonResponse
    {
        $permissions = Permission::all();

        return $this->successResponse(
            PermissionResource::collection($permissions),
            'Daftar permission berhasil dimuat'
        );
    }
}
